# A MySQL of its own for the film, with nothing in it but the database that the film shows. It is gone afterwards.
import contextlib, pathlib, shutil, subprocess, tempfile, time
import mysql.connector
PORT, seed = 3399, pathlib.Path(__file__).resolve().parent / "seed.sql"

@contextlib.contextmanager
def own_mysql():
    program = shutil.which("mysqld") or max(pathlib.Path("C:/Program Files/MySQL").glob("MySQL Server */bin/mysqld.exe"))
    with tempfile.TemporaryDirectory(prefix="film-mysql-", ignore_cleanup_errors=True) as room:
        start = [str(program), "--no-defaults", f"--datadir={room}/data"]
        subprocess.run([*start, "--initialize-insecure"], check=True)
        server = subprocess.Popen([*start, f"--port={PORT}", "--bind-address=127.0.0.1", "--mysqlx=OFF", "--no-monitor"])
        try:
            for _ in range(120):
                try: link = mysql.connector.connect(host="127.0.0.1", port=PORT, user="root", password=""); break
                except mysql.connector.Error: time.sleep(.5)
            cursor = link.cursor()
            for one in seed.read_text(encoding="utf-8").split(";"):
                if one.strip(): cursor.execute(one)
            link.commit(); link.close()
            yield
        finally: server.terminate(); server.wait()
