"""Generate the initial PostgreSQL DDL from the same metadata used by SQLite."""

from sqlalchemy.schema import CreateTable, CreateIndex
from sqlalchemy.dialects import postgresql
from .db import Base

if __name__ == "__main__":
    dialect = postgresql.dialect()
    print("BEGIN;")
    for table in Base.metadata.sorted_tables:
        ddl = str(CreateTable(table).compile(dialect=dialect)).strip()
        print("\n".join(line.rstrip() for line in ddl.splitlines()) + ";")
        for index in sorted(table.indexes, key=lambda i: i.name):
            print(str(CreateIndex(index).compile(dialect=dialect)) + ";")
        # API is the table owner. Unprivileged roles have no direct read access.
        print(f"ALTER TABLE {table.name} ENABLE ROW LEVEL SECURITY;")
        print(f"REVOKE ALL ON TABLE {table.name} FROM PUBLIC;")
    print("COMMIT;")
