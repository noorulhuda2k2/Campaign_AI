from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

from .core.config import DATABASE_URL

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
)
if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def enable_sqlite_foreign_keys(connection, _):
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def ensure_product_schema(product_table, product_image_table) -> None:
    inspector = inspect(engine)
    if not inspector.has_table(product_table.name):
        return

    preparer = engine.dialect.identifier_preparer
    with engine.begin() as connection:
        for table in (product_table, product_image_table):
            if not inspector.has_table(table.name):
                continue
            existing_columns = {column["name"] for column in inspector.get_columns(table.name)}
            table_name = preparer.quote(table.name)
            for column in table.columns:
                if column.name not in existing_columns:
                    column_name = preparer.quote(column.name)
                    column_type = column.type.compile(dialect=engine.dialect)
                    connection.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {column_name} {column_type}"))

        table_name = preparer.quote(product_table.name)
        connection.execute(text(f"UPDATE {table_name} SET product_status = 'Active' WHERE product_status IS NULL"))
        connection.execute(text(f"UPDATE {table_name} SET stock_quantity = 0 WHERE stock_quantity IS NULL"))
        connection.execute(text(f"UPDATE {table_name} SET min_order_quantity = 1 WHERE min_order_quantity IS NULL"))
        connection.execute(text(
            f"UPDATE {table_name} SET stock_status = CASE "
            "WHEN LOWER(COALESCE(availability_status, '')) = 'out of stock' THEN 'Out of Stock' "
            "ELSE 'In Stock' END WHERE stock_status IS NULL"
        ))
        for column in ("specifications", "marketing_information", "usage_information", "skincare_information", "seo_information"):
            quoted_column = preparer.quote(column)
            connection.execute(text(f"UPDATE {table_name} SET {quoted_column} = '{{}}' WHERE {quoted_column} IS NULL"))

        image_table_name = preparer.quote(product_image_table.name)
        connection.execute(text(
            f"UPDATE {image_table_name} SET image_type = "
            "CASE WHEN is_primary = 1 THEN 'main' ELSE 'gallery' END WHERE image_type IS NULL"
        ))

    for index in product_table.indexes:
        index.create(bind=engine, checkfirst=True)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
