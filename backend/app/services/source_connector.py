"""Source connector service for testing database and blob storage connectivity."""


from typing import Any, Dict, List, Optional
import io
import pandas as pd


class SourceConnector:
    """Utility service to interact with external data sources."""

    @staticmethod
    def test_db_connection(
        source_type: str,
        host: str,
        port: int,
        database: str,
        user: str,
        password: str,
    ) -> Dict[str, Any]:
        """Test connectivity to a relational database."""
        try:
            if source_type in ("mysql", "azure_mysql"):
                import pymysql

                ssl_args = {"check_hostname": False} if source_type == "azure_mysql" else None
                conn = pymysql.connect(
                    host=host,
                    port=int(port),
                    user=user,
                    password=password,
                    database=database,
                    connect_timeout=6,
                    ssl=ssl_args,
                )
                with conn.cursor() as cursor:
                    cursor.execute("SELECT 1;")
                conn.close()
                return {"success": True, "message": f"Successfully connected to {source_type} ({database})."}

            elif source_type == "postgresql":
                import psycopg2

                conn = psycopg2.connect(
                    host=host,
                    port=int(port),
                    user=user,
                    password=password,
                    dbname=database,
                    connect_timeout=6,
                )
                with conn.cursor() as cursor:
                    cursor.execute("SELECT 1;")
                conn.close()
                return {"success": True, "message": f"Successfully connected to PostgreSQL ({database})."}

            else:
                return {"success": False, "message": f"Unsupported database type: {source_type}"}

        except Exception as e:
            return {"success": False, "message": f"Database connection failed: {str(e)}"}

    @staticmethod
    def test_blob_connection(connection_string: str, container: str) -> Dict[str, Any]:
        """Test connectivity to Azure Blob Storage container."""
        try:
            from azure.storage.blob import BlobServiceClient

            service_client = BlobServiceClient.from_connection_string(connection_string)
            container_client = service_client.get_container_client(container)
            if container_client.exists():
                return {"success": True, "message": f"Successfully connected to Azure Blob container '{container}'."}
            return {"success": False, "message": f"Container '{container}' was not found in storage account."}
        except Exception as e:
            return {"success": False, "message": f"Azure Blob connection failed: {str(e)}"}

    @staticmethod
    def list_tables(
        source_type: str,
        host: str,
        port: int,
        database: str,
        user: str,
        password: str,
    ) -> List[str]:
        """List available tables in the specified database."""
        try:
            if source_type in ("mysql", "azure_mysql"):
                import pymysql

                ssl_args = {"check_hostname": False} if source_type == "azure_mysql" else None
                conn = pymysql.connect(
                    host=host,
                    port=int(port),
                    user=user,
                    password=password,
                    database=database,
                    connect_timeout=10,
                    ssl=ssl_args,
                )
                with conn.cursor() as cursor:
                    cursor.execute("SHOW TABLES;")
                    tables = [row[0] for row in cursor.fetchall()]
                conn.close()
                return tables

            elif source_type == "postgresql":
                import psycopg2

                conn = psycopg2.connect(
                    host=host,
                    port=int(port),
                    user=user,
                    password=password,
                    dbname=database,
                    connect_timeout=10,
                )
                with conn.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT table_name
                        FROM information_schema.tables
                        WHERE table_schema = 'public'
                        ORDER BY table_name;
                        """
                    )
                    tables = [row[0] for row in cursor.fetchall()]
                conn.close()
                return tables

        except Exception as e:
            raise RuntimeError(f"Error fetching tables: {str(e)}")

        return []

    @staticmethod
    def list_blobs(connection_string: str, container: str, prefix: str = "") -> List[str]:
        """List blob filenames (csv, parquet, json) in Azure Blob container."""
        try:
            from azure.storage.blob import BlobServiceClient

            service_client = BlobServiceClient.from_connection_string(connection_string)
            container_client = service_client.get_container_client(container)
            blobs = container_client.list_blobs(name_starts_with=prefix if prefix else None)
            valid_exts = (".csv", ".parquet", ".json", ".tsv")
            return [b.name for b in blobs if any(b.name.lower().endswith(ext) for ext in valid_exts)]
        except Exception as e:
            raise RuntimeError(f"Error listing blobs: {str(e)}")

    @staticmethod
    def get_total_row_count(
        source_type: str,
        connection_config: Dict[str, Any],
        table_name: Optional[str] = None,
        file_format: Optional[str] = None,
    ) -> int:
        """Query the exact total row count from the source database or blob."""
        try:
            if source_type in ("mysql", "azure_mysql"):
                import pymysql

                ssl_args = {"check_hostname": False} if source_type == "azure_mysql" else None
                conn = pymysql.connect(
                    host=connection_config.get("host", "localhost"),
                    port=int(connection_config.get("port", 3306)),
                    user=connection_config.get("user", "root"),
                    password=connection_config.get("password", ""),
                    database=connection_config.get("database", ""),
                    ssl=ssl_args,
                    connect_timeout=6,
                )
                with conn.cursor() as cursor:
                    cursor.execute(f"SELECT COUNT(*) FROM `{table_name}`;")
                    row = cursor.fetchone()
                    count = row[0] if row else 0
                conn.close()
                return int(count)

            elif source_type == "postgresql":
                import psycopg2

                conn = psycopg2.connect(
                    host=connection_config.get("host", "localhost"),
                    port=int(connection_config.get("port", 5432)),
                    user=connection_config.get("user", "postgres"),
                    password=connection_config.get("password", ""),
                    dbname=connection_config.get("database", ""),
                    connect_timeout=6,
                )
                with conn.cursor() as cursor:
                    cursor.execute(f'SELECT COUNT(*) FROM "{table_name}";')
                    row = cursor.fetchone()
                    count = row[0] if row else 0
                conn.close()
                return int(count)

            elif source_type == "azure_blob":
                df = SourceConnector.read_sample_df(
                    source_type, connection_config, table_name, file_format, limit=None
                )
                return len(df)
        except Exception:
            return 0
        return 0

    @staticmethod
    def read_sample_df(
        source_type: str,
        connection_config: Dict[str, Any],
        table_name: Optional[str] = None,
        file_format: Optional[str] = None,
        limit: Optional[int] = 1000,
    ) -> pd.DataFrame:
        """Fetch a pandas DataFrame from the configured source, with optional row limit (None/0 for all)."""
        limit_clause = f" LIMIT {limit}" if limit and limit > 0 else ""

        if source_type in ("mysql", "azure_mysql"):
            import pymysql

            ssl_args = {"check_hostname": False} if source_type == "azure_mysql" else None
            conn = pymysql.connect(
                host=connection_config.get("host", "localhost"),
                port=int(connection_config.get("port", 3306)),
                user=connection_config.get("user", "root"),
                password=connection_config.get("password", ""),
                database=connection_config.get("database", ""),
                ssl=ssl_args,
            )
            query = f"SELECT * FROM `{table_name}`{limit_clause};"
            df = pd.read_sql(query, conn)
            conn.close()
            return df

        elif source_type == "postgresql":
            import psycopg2

            conn = psycopg2.connect(
                host=connection_config.get("host", "localhost"),
                port=int(connection_config.get("port", 5432)),
                user=connection_config.get("user", "postgres"),
                password=connection_config.get("password", ""),
                dbname=connection_config.get("database", ""),
            )
            query = f'SELECT * FROM "{table_name}"{limit_clause};'
            df = pd.read_sql(query, conn)
            conn.close()
            return df

        elif source_type == "azure_blob":
            from azure.storage.blob import BlobServiceClient

            conn_str = connection_config.get("connection_string", "")
            container = connection_config.get("container", "")
            blob_path = table_name or connection_config.get("blob_path", "")

            service_client = BlobServiceClient.from_connection_string(conn_str)
            blob_client = service_client.get_blob_client(container=container, blob=blob_path)
            stream = blob_client.download_blob()
            data_bytes = stream.readall()

            fmt = (file_format or blob_path.split(".")[-1]).lower()
            nrows = limit if limit and limit > 0 else None
            if fmt == "csv":
                return pd.read_csv(io.BytesIO(data_bytes), nrows=nrows)
            elif fmt == "parquet":
                df = pd.read_parquet(io.BytesIO(data_bytes))
                return df.head(nrows) if nrows else df
            elif fmt == "json":
                df = pd.read_json(io.BytesIO(data_bytes), lines=True)
                return df.head(nrows) if nrows else df
            else:
                return pd.read_csv(io.BytesIO(data_bytes), nrows=nrows)

        raise ValueError(f"Unsupported source type: {source_type}")