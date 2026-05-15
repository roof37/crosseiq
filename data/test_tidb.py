import os
import ssl
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import create_engine, text

ROOT_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")

DATABASE_URL = (
    f"mysql+pymysql://{os.getenv('TIDB_USER')}:"
    f"{os.getenv('TIDB_PASSWORD')}@"
    f"{os.getenv('TIDB_HOST')}:"
    f"{os.getenv('TIDB_PORT')}/"
    f"{os.getenv('TIDB_DATABASE')}"
)

ssl_context = ssl.create_default_context()

engine = create_engine(
    DATABASE_URL,
    connect_args={
        "ssl": ssl_context
    }
)

with engine.connect() as conn:
    result = conn.execute(text("SELECT NOW();"))
    print(result.fetchone())