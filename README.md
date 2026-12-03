# ClearStream 🌊
### Enterprise PySpark Data Cleaning & Profiling Pipeline Platform

**ClearStream** is a production-grade, enterprise data engineering platform designed to handle messy, real-world datasets across multiple relational databases and cloud object stores (Azure Blob Storage). Built with **PySpark 3.5**, **FastAPI**, **React (JSX)**, and **Azure Database for MySQL**, ClearStream provides a clean, visual workflow to profile, cleanse, transform, and deliver curated datasets.

---

## 🚀 Core Pipeline Flow

ClearStream enforces a structured, audit-logged 4-stage data engineering lifecycle:

```
Create Flow ──▶ (1) Data Source ──▶ (2) Data Staging ──▶ (3) Data Cleaning ──▶ (4) Load
```

1. **Create Flow**: Define the pipeline name, target domain, and descriptive tags.
2. **Data Source**: Connect to enterprise databases (MySQL, Azure MySQL, PostgreSQL) or Azure Blob Storage (CSV, Parquet, JSON). Validate connectivity with live ping tests and browse remote tables/blobs.
3. **Data Staging & Column Profiler**: PySpark inspects raw sample records, infers data types, calculates null percentages, unique distinct counts, min/max ranges, and extracts sample values. Engineers can override data types (e.g. string to timestamp) and customize date format patterns (e.g. `yyyy-MM-dd`, `dd/MM/yyyy`).
4. **Data Cleaning Rules**: Build an ordered pipeline of PySpark transformations:
   - **Duplicate Removal**: Full row or targeted column subsets (keeping first/last).
   - **Missing Value Handling**: Drop null rows, fill with constant, mean, median, mode, or forward-fill across window partitions.
   - **Outlier Detection**: Interquartile Range (IQR 1.5x) or Z-score boundaries with automatic dropping or Winsorized capping.
   - **Standardization**: Trimming whitespace, uppercase/lowercase casing, and regex pattern replacements via PySpark UDFs.
5. **Destination Load & Quality Validation**: Load the curated dataset into the designated target storage with configurable write modes (`overwrite` or `append`), while generating SQL quality assertion logs.

---

## 🛠️ Architecture & Tech Stack

| Layer | Component | Description |
|---|---|---|
| **Data Engine** | PySpark 3.5 | Distributed transformations, UDFs, window functions, and schema casting |
| **Backend API** | FastAPI (Python 3.11) | Async RESTful API, Pydantic v2 schemas, and background execution workers |
| **Metadata Store** | Azure Database for MySQL | Async SQLAlchemy 2.0 ORM storing flows, sources, profiles, rules, and run logs |
| **Cloud Storage** | Azure Blob Storage | Multi-format ingestion and egress (CSV, Parquet, JSON) |
| **Frontend UI** | React 18 (JSX) + Vite | Enterprise SaaS design system, Tailwind CSS, TanStack React Query, Lucide icons |
| **Containerization** | Docker & Compose | Multi-stage container builds with OpenJDK 17 for PySpark execution |

---

## 🗄️ Azure MySQL Metadata Schema

ClearStream persists all application state and telemetry in Azure MySQL across 6 normalized tables:

- `flows`: Pipeline definitions, status (`draft`, `active`, `paused`), and step progress.
- `sources`: Connected source configurations (host, port, credentials, container, table/file name).
- `column_profiles`: Per-column inferred types, user type overrides, date formats, null %, distinct counts, min/max, and samples.
- `cleaning_rules`: Ordered sequence of transformation rules (`dedup`, `impute`, `outlier`, `standardize`) with execution parameters.
- `load_configs`: Target destination parameters, table/blob paths, and write modes.
- `pipeline_runs`: Execution history, run status (`pending`, `running`, `success`, `failed`), execution duration, rows in, rows out, and console logs.

---

## 🏁 Quick Start

### 1. Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure your .env file
cp .env.example .env
# Edit .env with your Azure MySQL credentials and storage settings

# Start FastAPI server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

The interactive API documentation will be available at:
`http://localhost:8000/docs`

---

### 2. Frontend Setup

```bash
cd frontend

# Install Node dependencies
npm install

# Start Vite React development server
npm run dev
```

The ClearStream web application will open at:
`http://localhost:5173`

---

### 3. Running via Docker Compose

Run the entire platform (FastAPI + PySpark + React frontend + local MySQL dev store) in one command:

```bash
docker-compose up --build
```

---

## 🔐 Environment Configuration (`backend/.env`)

```ini
# Azure Database for MySQL Metadata Store
DB_HOST=your-azure-mysql.mysql.database.azure.com
DB_PORT=3306
DB_USER=your_user
DB_PASSWORD=your_password
DB_NAME=clearstream

# Azure Blob Storage (Optional)
AZURE_STORAGE_CONNECTION_STRING=DefaultEndpointsProtocol=https;AccountName=...;AccountKey=...;EndpointSuffix=core.windows.net

# Application Settings
APP_ENV=development
APP_HOST=0.0.0.0
APP_PORT=8000
CORS_ORIGINS=http://localhost:5173

# PySpark Engine
SPARK_MASTER=local[*]
SPARK_APP_NAME=ClearStream
```