// What the page has to know about SQL: which words have a meaning, and what could come next.

const PARTS = /(\s+)|(--(?=\s|$)[^\n]*|#[^\n]*|\/\*[^]*?(?:\*\/|$))|('(?:[^'\\]|\\[^]|'')*(?:'|$)|"(?:[^"\\]|\\[^]|"")*(?:"|$))|(`(?:[^`]|``)*(?:`|$))|(0x[0-9a-f]+(?![\p{L}\p{N}_$])|(?:\d+(?:\.\d*)?|\.\d+)(?:e[+\-]?\d+)?(?![\p{L}\p{N}_$]))|(@{0,2}[\p{L}\p{N}_$]+)|([^])/giu;
const KINDS = ["space", "comment", "string", "name", "number", "word", "sign"];

const KEYWORDS = new Set(`SELECT FROM WHERE AND OR NOT IN IS NULL LIKE BETWEEN EXISTS ORDER BY GROUP HAVING LIMIT OFFSET ASC DESC DISTINCT ALL ANY AS ON USING JOIN INNER LEFT RIGHT CROSS OUTER NATURAL UNION EXCEPT INTERSECT
  INSERT INTO VALUES VALUE UPDATE SET DELETE REPLACE DUPLICATE KEY CREATE TABLE DATABASE SCHEMA VIEW INDEX DROP ALTER ADD COLUMN MODIFY CHANGE RENAME TO TRUNCATE PRIMARY FOREIGN REFERENCES UNIQUE CHECK CONSTRAINT DEFAULT AUTO_INCREMENT
  CASCADE RESTRICT IF THEN ELSE CASE WHEN END SHOW TABLES DATABASES COLUMNS DESCRIBE EXPLAIN USE WITH RECURSIVE OVER PARTITION ROWS TRUE FALSE DIV MOD XOR REGEXP INTERVAL START TRANSACTION BEGIN COMMIT ROLLBACK
  INT INTEGER BIGINT SMALLINT TINYINT DECIMAL NUMERIC FLOAT DOUBLE CHAR VARCHAR TEXT DATE DATETIME TIMESTAMP TIME YEAR BOOLEAN ENUM JSON BLOB UNSIGNED ENGINE CHARSET COLLATE GRANT REVOKE FLUSH FOR EACH ROW TRIGGER AFTER BEFORE`.split(/\s+/));
const FUNCTIONS = ["COUNT", "SUM", "AVG", "MIN", "MAX", "ROUND", "CONCAT", "UPPER", "LOWER", "LENGTH", "SUBSTRING", "TRIM", "REPLACE", "COALESCE", "IFNULL", "NULLIF", "ABS", "NOW", "CURDATE", "YEAR", "MONTH", "DAY", "DATEDIFF", "ROW_NUMBER", "RANK", "GROUP_CONCAT", "CAST", "FLOOR", "CEIL", "MOD", "IF"];
const OFFERED = ["SELECT", "FROM", "WHERE", "AND", "OR", "NOT", "IN", "IS NULL", "IS NOT NULL", "LIKE", "BETWEEN", "ORDER BY", "GROUP BY", "HAVING", "LIMIT", "DESC", "DISTINCT", "JOIN", "LEFT JOIN", "ON", "AS", "UNION", "INSERT INTO", "VALUES", "UPDATE", "SET", "DELETE FROM", "CREATE TABLE", "CREATE DATABASE", "DROP TABLE", "DROP DATABASE", "ALTER TABLE", "ADD COLUMN", "TRUNCATE TABLE", "SHOW TABLES", "SHOW DATABASES", "DESCRIBE", "USE", "CASE", "WHEN", "THEN", "ELSE", "END", "EXISTS", "PRIMARY KEY", "AUTO_INCREMENT", "DEFAULT", "NOT NULL"];

export function parts(text) {
  const found = [];
  for (const one of text.matchAll(PARTS)) {
    const at = one.slice(1).findIndex((part) => part !== undefined);
    found.push({ kind: KINDS[at], text: one[0], start: one.index, end: one.index + one[0].length, up: at === 5 ? one[0].toUpperCase() : one[0] });
  }
  return found;
}
// How each part is shown.
export function shades(text) {
  const all = parts(text);
  return all.map((one, i) => {
    const next = all.slice(i + 1).find((x) => x.kind !== "space");
    const kind = one.kind === "word" ? (KEYWORDS.has(one.up) && all[i - 1]?.text !== "." || (next?.text === "(" && FUNCTIONS.includes(one.up)) ? "keyword" : "plain") : one.kind === "string" || one.kind === "number" ? "given" : one.kind === "comment" ? "aside" : one.kind === "sign" ? "sign" : "plain";
    return { ...one, kind };
  });
}

export const quoted = (name) => (/^[A-Za-z_$][\w$]*$/.test(name) && !KEYWORDS.has(name.toUpperCase()) ? name : `\`${name.replaceAll("`", "``")}\``);
const bare = (one) => (one.kind === "name" ? one.text.replace(/^`|`$/g, "").replaceAll("``", "`") : one.text);

// The tables a query speaks of, with the short names it gives them.
export function tablesIn(text) {
  const all = parts(text).filter((one) => one.kind !== "space" && one.kind !== "comment"), found = [];
  let waits = false, listing = false;
  for (let i = 0; i < all.length; i += 1) {
    const one = all[i];
    if (["FROM", "JOIN", "UPDATE", "INTO", "TABLE", "DESCRIBE"].includes(one.up)) { waits = true; listing = one.up === "FROM" || one.up === "UPDATE"; }
    else if (one.text === "," && listing) waits = true;
    else if (waits && (one.kind === "name" || one.kind === "word") && !KEYWORDS.has(one.up)) {
      let table = bare(one), database = null, at = [one.start, one.end];
      if (all[i + 1]?.text === "." && all[i + 2]) { database = table; table = bare(all[i + 2]); at = [all[i + 2].start, all[i + 2].end]; i += 2; }
      if (all[i + 1]?.up === "AS") i += 1;
      const short = all[i + 1] && ["name", "word"].includes(all[i + 1].kind) && !KEYWORDS.has(all[i + 1].up) ? bare(all[++i]) : null;
      found.push({ table, database, short, at });
      waits = false;
    } else if (one.kind === "word" && KEYWORDS.has(one.up) && !["IF", "EXISTS", "NOT", "LEFT", "RIGHT", "INNER", "OUTER", "CROSS", "NATURAL", "ON"].includes(one.up)) { waits = false; listing = false; }
  }
  return found;
}

// What could stand at `at`. known: { databases, database, table, tables(database) → [{ name, columns }] or null }
export function complete(text, at, known) {
  const all = parts(text), here = all.find((one) => one.start < at && one.end >= at);
  if (!here || here.end !== at && here.kind !== "word" || ["string", "comment", "number"].includes(here.kind)) return null;
  const before = all.filter((one) => one.end <= (here.text === "." ? here.end : here.start) && one.kind !== "space" && one.kind !== "comment");
  const dot = here.text === "." || before[before.length - 1]?.text === ".";
  if (!dot && !["word", "name"].includes(here.kind)) return null;
  const from = here.text === "." ? here.end : here.start, typed = here.text === "." ? "" : text.slice(here.start, at).replace(/^`/, "");
  const spoken = tablesIn(text), mine = known.tables(known.database) || [];
  const own = (table, database) => (known.tables(database || known.database) || []).find((one) => one.name.toLowerCase() === table.toLowerCase());
  const columnsOf = (table) => (table ? table.columns.map((one) => ({ text: quoted(one.name), name: one.name, about: one.type, kind: "column", of: table.name })) : []);
  const tablesOf = (list) => list.map((one) => ({ text: quoted(one.name), name: one.name, about: "table", kind: "table" }));
  let list = [];
  if (dot) {
    const owner = bare(before[before.length - (here.text === "." ? 2 : 2)] || { text: "" });
    const said = spoken.find((one) => (one.short || one.table).toLowerCase() === owner.toLowerCase());
    if (said) list = columnsOf(own(said.table, said.database));
    else if (known.databases.some((one) => one.toLowerCase() === owner.toLowerCase())) list = tablesOf(known.tables(known.databases.find((one) => one.toLowerCase() === owner.toLowerCase())) || []);
    else list = columnsOf(own(owner));
  } else {
    const last = [...before].reverse().find((one) => one.kind === "word" && KEYWORDS.has(one.up))?.up, near = before[before.length - 1];
    const wantsTable = ["FROM", "JOIN", "INTO", "UPDATE", "TABLE", "DESCRIBE"].includes(near?.up) || (near?.text === "," && last === "FROM");
    const small = /^[a-z]/.test(all.find((one) => one.kind === "word")?.text || "") && typed !== typed.toUpperCase();
    const say = (word) => (small ? word.toLowerCase() : word);
    const words = OFFERED.map((one) => ({ text: say(one), name: say(one), kind: "word" })), functions = FUNCTIONS.map((one) => ({ text: `${say(one)}(`, name: say(one), kind: "function", about: "function" }));
    const bases = known.databases.map((one) => ({ text: quoted(one), name: one, about: "database", kind: "database" }));
    if (near?.up === "USE") list = bases;
    else if (wantsTable) list = [...tablesOf(mine), ...bases, ...words.slice(0, 1)];
    else {
      // Before any table is named: the columns of the one that is open, and then of all the others.
      const named = spoken.flatMap((one) => columnsOf(own(one.table, one.database)));
      const all = named.length ? named : [...mine].sort((a, b) => (b.name === known.table) - (a.name === known.table)).flatMap((table) => columnsOf(table).map((one) => ({ ...one, about: table.name })));
      const seen = new Set(), columns = all.filter((one) => !seen.has(one.name) && seen.add(one.name));
      const shorts = spoken.filter((one) => one.short).map((one) => ({ text: one.short, name: one.short, about: one.table, kind: "table" }));
      list = before.length ? [...columns, ...shorts, ...words, ...functions, ...tablesOf(mine)] : words;
    }
  }
  const want = typed.toLowerCase();
  const ranked = list.map((one, i) => { const name = one.name.toLowerCase(); return [name.startsWith(want) ? 0 : want.length > 1 && name.includes(want) ? 1 : 9, i, one]; }).filter(([n]) => n < 9).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , one]) => one);
  const seen = new Set(), found = ranked.filter((one) => !seen.has(one.name.toLowerCase()) && seen.add(one.name.toLowerCase())).slice(0, 40);
  if (!found.length || found.length === 1 && found[0].name.toLowerCase() === want) return null;
  if (!dot && !want) return null;
  // A whole word that is typed out needs no list below it.
  if (found[0].name.toLowerCase() === want && found[0].kind === "word") return null;
  return { from, to: here.text === "." ? at : Math.max(at, here.end), list: found };
}
