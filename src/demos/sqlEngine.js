import { loadScript } from "./loadScript";

const SQLJS = "https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/";

const SEED = `
ATTACH ':memory:' AS school;
ATTACH ':memory:' AS shop;
CREATE TABLE school.students (id INTEGER PRIMARY KEY, name VARCHAR(40) NOT NULL, grade INT, section CHAR(1), city VARCHAR(30));
INSERT INTO school.students VALUES (1,'Student A',11,'A','Jeddah'),(2,'Student B',11,'B','Jeddah'),(3,'Student C',12,'A','Riyadh'),(4,'Student D',10,'C','Lahore'),(5,'Student E',12,'B','Kuala Lumpur'),(6,'Student F',10,'A','Karachi');
CREATE TABLE school.subjects (code VARCHAR(8) PRIMARY KEY, title VARCHAR(40) NOT NULL, hours INT DEFAULT 4);
INSERT INTO school.subjects VALUES ('CS','Computer Science',5),('MA','Mathematics',6),('PH','Physics',4),('EN','English',4);
CREATE TABLE school.marks (student_id INT NOT NULL, subject VARCHAR(8) NOT NULL, mark INT, PRIMARY KEY (student_id, subject));
INSERT INTO school.marks VALUES (1,'CS',94),(1,'MA',88),(2,'CS',71),(2,'PH',80),(3,'MA',97),(3,'CS',90),(4,'EN',76),(5,'PH',85),(5,'CS',68),(6,'MA',73);
CREATE TABLE shop.products (id INTEGER PRIMARY KEY, product VARCHAR(40) NOT NULL, price DECIMAL(8,2), stock INT DEFAULT 0);
INSERT INTO shop.products VALUES (1,'Keyboard',129.90,14),(2,'Mouse',59.50,32),(3,'Monitor',689.00,6),(4,'USB hub',45.00,0);
CREATE TABLE shop.orders (id INTEGER PRIMARY KEY, product_id INT NOT NULL, quantity INT NOT NULL, ordered_on DATE);
INSERT INTO shop.orders VALUES (1,1,2,'2024-08-14'),(2,3,1,'2024-08-20'),(3,2,5,'2024-09-02');
`;

const clean = (name) => name.replace(/[`"';]/g, "").trim();
const quote = (name) => `"${clean(name)}"`;

// A tiny MySQL-flavoured layer over in-memory SQLite: the handful of MySQL-only
// commands the original app relies on are translated, everything else is
// passed straight through.
export async function createEngine() {
  await loadScript(`${SQLJS}sql-wasm.js`);
  const SQL = await window.initSqlJs({ locateFile: (file) => SQLJS + file });
  const db = new SQL.Database();
  db.exec(SEED);

  const rows = (sql) => db.exec(sql)[0] || { columns: [], values: [] };
  const databases = () => rows("PRAGMA database_list").values.map((row) => row[1]).filter((name) => name !== "main" && name !== "temp");
  const requireDb = (name) => {
    const wanted = clean(name || "").toLowerCase();
    if (!wanted) throw new Error("No database selected, choose a database first");
    const match = databases().find((item) => item.toLowerCase() === wanted);
    if (!match) throw new Error(`Unknown database '${clean(name)}'`);
    return match;
  };
  const tables = (name) => {
    const target = requireDb(name);
    return rows(`SELECT name FROM ${quote(target)}.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).values.map((row) => row[0]);
  };
  const describe = (table, database) => {
    const parts = clean(table).split(".");
    const name = parts.pop();
    const target = requireDb(parts[0] || database);
    const info = rows(`PRAGMA ${quote(target)}.table_info(${quote(name)})`).values;
    if (!info.length) throw new Error(`Table '${target}.${name}' doesn't exist`);
    return {
      columns: ["Field", "Type", "Null", "Key", "Default"],
      values: info.map(([, field, type, notNull, fallback, key]) => [field, type.toLowerCase(), notNull || key ? "NO" : "YES", key ? "PRI" : "", fallback]),
    };
  };

  const run = (input, database = "") => {
    const sql = input.trim().replace(/;+\s*$/, "");
    let match;
    if (/^show\s+databases$/i.test(sql)) return { columns: ["Database"], values: databases().map((name) => [name]) };
    if ((match = sql.match(/^show\s+tables(?:\s+(?:in|from)\s+(\S+))?$/i))) {
      const target = requireDb(match[1] || database);
      return { columns: [`Tables_in_${target}`], values: tables(target).map((name) => [name]) };
    }
    if ((match = sql.match(/^desc(?:ribe)?\s+(\S+)$/i))) return describe(match[1], database);
    if ((match = sql.match(/^use\s+(\S+)$/i))) return { use: requireDb(match[1]), columns: [], values: [], message: "Database changed" };

    // Unqualified table names belong to the selected database, as in MySQL.
    let statement = sql;
    if (database) {
      const target = requireDb(database);
      const known = new Map(tables(target).map((name) => [name.toLowerCase(), name]));
      statement = statement.replace(/\b(from|join|into|update|table(?:\s+if(?:\s+not)?\s+exists)?)\s+([`"]?)(\w+)\2(?!\s*\.|\w)/gi, (whole, keyword, _mark, name) => {
        const creating = /^\s*create\s/i.test(statement) && /^table/i.test(keyword);
        return creating || known.has(name.toLowerCase()) ? `${keyword} ${quote(target)}.${quote(name)}` : whole;
      });
    }
    const result = db.exec(statement);
    if (result.length) return result[result.length - 1];
    const changed = /^\s*(insert|update|delete|replace)\b/i.test(sql) ? db.getRowsModified() : null;
    return { columns: [], values: [], message: changed === null ? "Query OK" : `Query OK, ${changed} row${changed === 1 ? "" : "s"} affected` };
  };

  return { run, databases, tables, describe, close: () => db.close() };
}
