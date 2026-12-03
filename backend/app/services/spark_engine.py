"""PySpark data cleaning and column profiling engine."""


from typing import Any, Dict, List, Optional, Tuple
import logging
import math
import numpy as np
import pandas as pd

logger = logging.getLogger("clearstream.spark_engine")


class SparkEngine:
    """Singleton SparkEngine managing PySpark sessions and transformations."""

    _instance = None
    _spark = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(SparkEngine, cls).__new__(cls)
        return cls._instance

    def get_spark_session(self):
        """Lazy initialization of SparkSession."""
        if self._spark is None:
            try:
                from pyspark.sql import SparkSession
                from app.config import settings

                self._spark = (
                    SparkSession.builder
                    .appName(settings.spark_app_name)
                    .master(settings.spark_master)
                    .config("spark.sql.adaptive.enabled", "true")
                    .config("spark.sql.execution.arrow.pyspark.enabled", "true")
                    .config("spark.driver.memory", "2g")
                    .getOrCreate()
                )
                logger.info("PySpark session successfully initialized.")
            except Exception as e:
                logger.warning(f"PySpark initialization notice: {e}. Falling back to Pandas/NumPy high-performance engine.")
                self._spark = None
        return self._spark

    # ── Profiling ─────────────────────────────────────────────────────────────

    def profile_dataframe(self, df_input: Any, max_sample: int = 5) -> List[Dict[str, Any]]:
        """
        Calculates comprehensive column statistics including inferred types,
        null counts/percentages, unique counts, min/max/mean, and sample values.
        Accepts PySpark DataFrame or Pandas DataFrame.
        """
        # Convert to pandas for metadata extraction if it is a Spark DF
        if hasattr(df_input, "toPandas"):
            try:
                pdf = df_input.limit(5000).toPandas()
            except Exception:
                pdf = df_input.toPandas()
        else:
            pdf = df_input

        profiles = []
        total_rows = len(pdf)

        for col in pdf.columns:
            series = pdf[col]
            null_count = int(series.isna().sum())
            null_pct = round((null_count / total_rows * 100.0), 2) if total_rows > 0 else 0.0

            # Inferred PySpark type
            dtype_str = str(series.dtype).lower()
            if "int" in dtype_str:
                inferred_type = "IntegerType"
            elif "float" in dtype_str or "double" in dtype_str:
                inferred_type = "DoubleType"
            elif "bool" in dtype_str:
                inferred_type = "BooleanType"
            elif "datetime" in dtype_str:
                inferred_type = "TimestampType"
            else:
                # Check if values look like dates
                sample_non_null = series.dropna().head(20)
                is_date = False
                if len(sample_non_null) > 0:
                    try:
                        pd.to_datetime(sample_non_null, errors="raise")
                        is_date = True
                    except Exception:
                        is_date = False
                inferred_type = "DateType" if is_date else "StringType"

            # Distinct count
            distinct_count = int(series.nunique(dropna=True))

            # Numeric stats
            min_val = None
            max_val = None
            mean_val = None

            if pd.api.types.is_numeric_dtype(series):
                valid_num = series.dropna()
                if len(valid_num) > 0:
                    min_val = str(round(float(valid_num.min()), 4))
                    max_val = str(round(float(valid_num.max()), 4))
                    m = float(valid_num.mean())
                    mean_val = round(m, 4) if not math.isnan(m) else None
            elif pd.api.types.is_datetime64_any_dtype(series):
                valid_dt = series.dropna()
                if len(valid_dt) > 0:
                    min_val = str(valid_dt.min())
                    max_val = str(valid_dt.max())
            else:
                valid_str = series.dropna().astype(str)
                if len(valid_str) > 0:
                    min_val = str(valid_str.min())[:50]
                    max_val = str(valid_str.max())[:50]

            # Sample non-null values
            samples = []
            for val in series.dropna().unique()[:max_sample]:
                if isinstance(val, (pd.Timestamp, np.datetime64)):
                    samples.append(str(val))
                elif isinstance(val, (float, np.floating)):
                    samples.append(str(round(float(val), 4)))
                else:
                    samples.append(str(val))

            profiles.append({
                "column_name": str(col),
                "inferred_type": inferred_type,
                "user_type": inferred_type,
                "date_format": "yyyy-MM-dd" if "date" in inferred_type else None,
                "null_count": null_count,
                "null_percentage": null_pct,
                "distinct_count": distinct_count,
                "min_value": min_val,
                "max_value": max_val,
                "mean_value": mean_val,
                "sample_values": samples,
                "is_selected": True,
            })

        return profiles

    # ── PySpark & Pandas Transformations ──────────────────────────────────────

    def apply_type_conversions(
        self,
        df: Any,
        column_profiles: List[Dict[str, Any]]
    ) -> Any:
        """
        Applies user-selected types and date formats across designated columns.
        Supports both PySpark DataFrame and Pandas DataFrame.
        """
        is_spark = hasattr(df, "withColumn")

        if is_spark:
            from pyspark.sql import functions as F
            from pyspark.sql.types import (
                StringType, IntegerType, LongType, FloatType, DoubleType,
                BooleanType, DateType, TimestampType
            )

            for prof in column_profiles:
                col = prof.get("column_name")
                target_type = prof.get("user_type") or prof.get("inferred_type")
                date_format = prof.get("date_format") or "yyyy-MM-dd"

                if not col or col not in df.columns:
                    continue

                norm_type = str(target_type or "").lower().replace("type", "").strip()

                if norm_type in ("integer", "int", "long", "bigint"):
                    df = df.withColumn(col, F.col(col).cast(LongType()))
                elif norm_type in ("float", "double", "decimal", "numeric"):
                    df = df.withColumn(col, F.col(col).cast(DoubleType()))
                elif norm_type in ("bool", "boolean"):
                    df = df.withColumn(col, F.col(col).cast(BooleanType()))
                elif norm_type == "date":
                    df = df.withColumn(col, F.to_date(F.col(col).cast(StringType()), date_format))
                elif norm_type in ("datetime", "timestamp"):
                    df = df.withColumn(col, F.to_timestamp(F.col(col).cast(StringType()), date_format))
                else:
                    df = df.withColumn(col, F.col(col).cast(StringType()))
            return df

        else:
            # Pandas mode
            pdf = df.copy()
            for prof in column_profiles:
                col = prof.get("column_name")
                target_type = prof.get("user_type") or prof.get("inferred_type")
                date_format = prof.get("date_format")

                if not col or col not in pdf.columns:
                    continue

                norm_type = str(target_type or "").lower().replace("type", "").strip()

                try:
                    if norm_type in ("integer", "int", "long", "bigint"):
                        pdf[col] = pd.to_numeric(pdf[col], errors="coerce").astype("Int64")
                    elif norm_type in ("float", "double", "decimal", "numeric"):
                        pdf[col] = pd.to_numeric(pdf[col], errors="coerce")
                    elif norm_type in ("bool", "boolean"):
                        pdf[col] = pdf[col].astype("boolean")
                    elif norm_type in ("date", "datetime", "timestamp"):
                        fmt = date_format.replace("yyyy", "%Y").replace("MM", "%m").replace("dd", "%d") if date_format else None
                        pdf[col] = pd.to_datetime(pdf[col], format=fmt, errors="coerce")
                    else:
                        pdf[col] = pdf[col].astype(str).replace("nan", None).replace("<NA>", None)
                except Exception as e:
                    logger.warning(f"Could not convert column {col} to {target_type}: {e}")

            return pdf

    def apply_cleaning_rules(self, df: Any, rules: List[Dict[str, Any]]) -> Tuple[Any, List[str]]:
        """
        Executes an ordered pipeline of data cleaning rules:
        - Duplicate removal (all or subset columns)
        - Missing value imputation (drop, constant, mean, median, mode, forward-fill)
        - Outlier detection & treatment (IQR, Z-score -> drop or cap)
        - Standardization (trim, uppercase, lowercase, regex_replace)
        """
        is_spark = hasattr(df, "withColumn")
        logs: List[str] = []

        # Sort rules by order_index
        sorted_rules = sorted(rules, key=lambda r: r.get("order_index", 0))

        for rule in sorted_rules:
            if not rule.get("is_enabled", True):
                continue

            rule_type = rule.get("rule_type")
            col = rule.get("column_name")
            config = rule.get("config", {}) or {}

            logs.append(f"Applying rule: {rule_type} on column: '{col or 'ALL'}' with config: {config}")

            if is_spark:
                df, log_msg = self._apply_spark_rule(df, rule_type, col, config)
            else:
                df, log_msg = self._apply_pandas_rule(df, rule_type, col, config)

            if log_msg:
                logs.append(f"  -> {log_msg}")

        return df, logs

    def _apply_spark_rule(self, df: Any, rule_type: str, col: Optional[str], config: Dict[str, Any]) -> Tuple[Any, str]:
        from pyspark.sql import functions as F
        from pyspark.sql.window import Window

        if rule_type == "dedup":
            subset = config.get("columns") or ([col] if col else None)
            subset = [c for c in subset if c in df.columns] if subset else None
            initial_count = df.count()
            df = df.dropDuplicates(subset=subset)
            removed = initial_count - df.count()
            return df, f"Removed {removed} duplicate rows (subset: {subset or 'ALL'})."

        elif rule_type == "impute":
            if not col or col not in df.columns:
                return df, f"Column '{col}' not found."
            strategy = config.get("strategy", "drop_row")

            if strategy == "drop_row":
                df = df.dropna(subset=[col])
                return df, f"Dropped rows where '{col}' is null."
            elif strategy == "constant":
                val = config.get("constant_value", "")
                df = df.fillna({col: val})
                return df, f"Imputed nulls in '{col}' with constant '{val}'."
            elif strategy == "mean":
                mean_val = df.select(F.mean(F.col(col))).first()[0]
                if mean_val is not None:
                    df = df.fillna({col: mean_val})
                return df, f"Imputed nulls in '{col}' with mean ({mean_val})."
            elif strategy == "forward_fill":
                w = Window.rowsBetween(Window.unboundedPreceding, Window.currentRow)
                df = df.withColumn(col, F.last(F.col(col), ignorenulls=True).over(w))
                return df, f"Forward-filled nulls in '{col}'."

        elif rule_type == "outlier":
            if not col or col not in df.columns:
                return df, f"Column '{col}' not found."
            action = config.get("action", "drop")  # drop or cap
            quantiles = df.approxQuantile(col, [0.25, 0.75], 0.01)
            q1, q3 = quantiles[0], quantiles[1]
            iqr = q3 - q1
            lower_bound = q1 - 1.5 * iqr
            upper_bound = q3 + 1.5 * iqr

            if action == "cap":
                df = df.withColumn(
                    col,
                    F.when(F.col(col) < lower_bound, lower_bound)
                    .when(F.col(col) > upper_bound, upper_bound)
                    .otherwise(F.col(col))
                )
                return df, f"Capped outliers in '{col}' between [{round(lower_bound, 2)}, {round(upper_bound, 2)}]."
            else:
                df = df.filter((F.col(col) >= lower_bound) & (F.col(col) <= upper_bound))
                return df, f"Filtered outliers in '{col}' outside [{round(lower_bound, 2)}, {round(upper_bound, 2)}]."

        elif rule_type == "standardize":
            if not col or col not in df.columns:
                return df, f"Column '{col}' not found."
            ops = config.get("operations", [])
            expr = F.col(col).cast("string")

            if "trim" in ops:
                expr = F.trim(expr)
            if "uppercase" in ops:
                expr = F.upper(expr)
            if "lowercase" in ops:
                expr = F.lower(expr)

            pattern = config.get("regex_pattern")
            replacement = config.get("regex_replacement", "")
            if pattern:
                expr = F.regexp_replace(expr, pattern, replacement)

            df = df.withColumn(col, expr)
            return df, f"Standardized '{col}' (ops: {ops})."

        return df, "No operation executed."

    def _apply_pandas_rule(self, df: pd.DataFrame, rule_type: str, col: Optional[str], config: Dict[str, Any]) -> Tuple[pd.DataFrame, str]:
        pdf = df.copy()

        if rule_type == "dedup":
            subset = config.get("columns") or ([col] if col else None)
            subset = [c for c in subset if c in pdf.columns] if subset else None
            initial_count = len(pdf)
            pdf = pdf.drop_duplicates(subset=subset, keep=config.get("keep", "first"))
            removed = initial_count - len(pdf)
            return pdf, f"Removed {removed} duplicate rows."

        elif rule_type == "impute":
            if not col or col not in pdf.columns:
                return pdf, f"Column '{col}' not found."
            strategy = config.get("strategy", "drop_row")

            if strategy == "drop_row":
                initial = len(pdf)
                pdf = pdf.dropna(subset=[col])
                return pdf, f"Dropped {initial - len(pdf)} rows where '{col}' was null."
            elif strategy == "constant":
                val = config.get("constant_value", "")
                pdf[col] = pdf[col].fillna(val)
                return pdf, f"Imputed nulls in '{col}' with constant '{val}'."
            elif strategy == "mean":
                mean_val = pd.to_numeric(pdf[col], errors="coerce").mean()
                pdf[col] = pdf[col].fillna(mean_val)
                return pdf, f"Imputed nulls in '{col}' with mean ({round(mean_val, 4)})."
            elif strategy == "median":
                med_val = pd.to_numeric(pdf[col], errors="coerce").median()
                pdf[col] = pdf[col].fillna(med_val)
                return pdf, f"Imputed nulls in '{col}' with median ({round(med_val, 4)})."
            elif strategy == "mode":
                mode_val = pdf[col].mode().iloc[0] if not pdf[col].mode().empty else ""
                pdf[col] = pdf[col].fillna(mode_val)
                return pdf, f"Imputed nulls in '{col}' with mode ({mode_val})."
            elif strategy == "forward_fill":
                pdf[col] = pdf[col].ffill()
                return pdf, f"Forward-filled nulls in '{col}'."

        elif rule_type == "outlier":
            if not col or col not in pdf.columns:
                return pdf, f"Column '{col}' not found."
            s = pd.to_numeric(pdf[col], errors="coerce")
            q1 = s.quantile(0.25)
            q3 = s.quantile(0.75)
            iqr = q3 - q1
            lower_bound = q1 - 1.5 * iqr
            upper_bound = q3 + 1.5 * iqr

            action = config.get("action", "drop")
            if action == "cap":
                pdf[col] = s.clip(lower=lower_bound, upper=upper_bound)
                return pdf, f"Capped outliers in '{col}' to range [{round(lower_bound, 2)}, {round(upper_bound, 2)}]."
            else:
                initial = len(pdf)
                pdf = pdf[(s >= lower_bound) & (s <= upper_bound)]
                return pdf, f"Removed {initial - len(pdf)} outlier rows in '{col}' outside [{round(lower_bound, 2)}, {round(upper_bound, 2)}]."

        elif rule_type == "standardize":
            if not col or col not in pdf.columns:
                return pdf, f"Column '{col}' not found."
            ops = config.get("operations", [])
            s = pdf[col].astype(str)

            if "trim" in ops:
                s = s.str.strip()
            if "uppercase" in ops:
                s = s.str.upper()
            if "lowercase" in ops:
                s = s.str.lower()

            pattern = config.get("regex_pattern")
            replacement = config.get("regex_replacement", "")
            if pattern:
                s = s.str.replace(pattern, replacement, regex=True)

            pdf[col] = s
            return pdf, f"Standardized '{col}' with operations: {ops}."

        return pdf, "No rule applied."

    # ── Destination Load ──────────────────────────────────────────────────────

    def write_to_destination(
        self,
        df: Any,
        target_type: str,
        connection_config: Dict[str, Any],
        target_table: Optional[str],
        write_mode: str = "overwrite",
    ) -> int:
        """Writes the cleaned dataset to the target database or Azure Blob Storage."""
        pdf = df.toPandas() if hasattr(df, "toPandas") else df
        row_count = len(pdf)

        # Defensively normalize enums to lowercase string
        target_type = target_type.value if hasattr(target_type, "value") else str(target_type).lower()
        if "." in target_type:
            target_type = target_type.split(".")[-1].lower()

        write_mode = write_mode.value if hasattr(write_mode, "value") else str(write_mode).lower()
        if "." in write_mode:
            write_mode = write_mode.split(".")[-1].lower()
        if write_mode not in ("overwrite", "append", "fail"):
            write_mode = "overwrite"

        pandas_if_exists = "replace" if write_mode == "overwrite" else write_mode
        target_table = (target_table or "cleaned_data").strip()

        if target_type in ("mysql", "azure_mysql"):
            from urllib.parse import quote_plus
            from sqlalchemy import create_engine

            host = connection_config.get("host", "localhost")
            port = int(connection_config.get("port", 3306))
            user = connection_config.get("user", "root")
            password = connection_config.get("password", "")
            database = connection_config.get("database", "")

            encoded_pwd = quote_plus(password) if password else ""
            engine_url = f"mysql+pymysql://{user}:{encoded_pwd}@{host}:{port}/{database}?charset=utf8mb4"

            conn_args = {}
            if target_type == "azure_mysql" or "azure.com" in str(host).lower():
                conn_args["ssl"] = {"check_hostname": False}

            eng = create_engine(engine_url, connect_args=conn_args)
            pdf.to_sql(name=target_table, con=eng, if_exists=pandas_if_exists, index=False)
            return row_count

        elif target_type == "postgresql":
            from urllib.parse import quote_plus
            from sqlalchemy import create_engine

            host = connection_config.get("host", "localhost")
            port = int(connection_config.get("port", 5432))
            user = connection_config.get("user", "postgres")
            password = connection_config.get("password", "")
            database = connection_config.get("database", "")

            encoded_pwd = quote_plus(password) if password else ""
            engine_url = f"postgresql+psycopg2://{user}:{encoded_pwd}@{host}:{port}/{database}"
            eng = create_engine(engine_url)
            pdf.to_sql(name=target_table, con=eng, if_exists=pandas_if_exists, index=False)
            return row_count

        elif target_type == "azure_blob":
            from azure.storage.blob import BlobServiceClient
            import io

            conn_str = connection_config.get("connection_string", "")
            container = connection_config.get("container", "")
            blob_path = target_table or "cleaned_data.csv"
            file_format = connection_config.get("file_format", "csv").lower()

            service_client = BlobServiceClient.from_connection_string(conn_str)
            blob_client = service_client.get_blob_client(container=container, blob=blob_path)

            if file_format == "parquet":
                buf = io.BytesIO()
                pdf.to_parquet(buf, index=False)
                data_bytes = buf.getvalue()
            elif file_format == "json":
                data_bytes = pdf.to_json(orient="records", lines=True).encode("utf-8")
            else:
                data_bytes = pdf.to_csv(index=False).encode("utf-8")

            blob_client.upload_blob(data_bytes, overwrite=(write_mode == "overwrite"))
            return row_count

        elif target_type == "csv_download":
            # Saved to local scratch directory for export
            import os
            os.makedirs("scratch", exist_ok=True)
            export_path = os.path.join("scratch", f"{target_table or 'export'}.csv")
            pdf.to_csv(export_path, index=False)
            return row_count

        raise ValueError(f"Unsupported target type: {target_type}")


spark_engine = SparkEngine()