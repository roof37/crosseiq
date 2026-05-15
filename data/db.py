import os
import ssl
from dotenv import load_dotenv
from sqlalchemy import create_engine

load_dotenv()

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
    connect_args={"ssl": ssl_context},
    pool_pre_ping=True
)