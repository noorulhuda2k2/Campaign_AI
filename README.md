# CampaignAI

**An Intelligent Multimodal Generative AI System for Social Media Advertising Campaign Creation**

CampaignAI is a web application for managing company and product information and organizing social media advertising campaigns. It provides account and profile management, structured campaign planning, campaign history and versions, asset uploads, and export workflows. Campaign asset generation is represented in the API and job model, but no generation provider is currently configured.

## Features

Implemented in the current codebase:

- Account signup/login, cookie-based access and refresh sessions, profile editing, password changes, and account deletion.
- Company profile, logo, brand asset, and product catalog management.
- Campaign creation, editing, duplication, archive, product association, filtering, and statistics.
- Campaign history, version snapshots, and restore endpoints.
- Upload, management, and download of campaign assets and campaign export archives.
- Campaign generation job lifecycle endpoints and storage pipeline. Generation is **incomplete** because no provider is configured; requests fail with a provider-not-configured error.

The current application does not implement a working LLM/image-generation integration or a connected vector database/RAG workflow. Dependencies in `requirements.txt` alone do not mean those features are wired into the application.

## Architecture

The React/Vite single-page application calls a FastAPI backend over HTTP. FastAPI uses SQLAlchemy models and SQLite by default, stores uploaded files and generated campaign artifacts on disk, and exposes OpenAPI documentation. Authentication uses password hashes and HTTP-only cookies. Campaign generation jobs have a provider interface, but its provider factory currently returns no provider.

```mermaid
flowchart LR
    U[User] --> FE[React 19 + TypeScript / Vite]
    FE -->|HTTP JSON, multipart, cookies| API[FastAPI REST API]
    API --> AUTH[Authentication and authorization]
    API --> ORM[SQLAlchemy models]
    ORM --> DB[(SQLite by default)]
    API --> FS[Local uploads and campaign storage]
    API --> JOB[Campaign generation job lifecycle]
    JOB --> PROVIDER[Provider interface: unconfigured]
    API --> DOCS[OpenAPI / Swagger UI]
```

## Technology stack

| Area | Technologies present |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router, Axios, Tailwind CSS, Radix UI, Recharts |
| Backend | Python, FastAPI, Uvicorn, Pydantic, SQLAlchemy |
| Database | SQLite by default; SQLAlchemy connection can be configured with `DATABASE_URL` |
| Authentication | Passlib/bcrypt password hashing, python-jose JWTs, HTTP-only cookies |
| Files | Local filesystem uploads and campaign artifact storage |
| Development | npm, concurrently, pytest, Ruff |

`requirements.txt` also lists AI, image, document, and data-science libraries. The active backend does not currently connect those dependencies to a functioning campaign generation or RAG provider.

## Repository layout

```text
Campaign AI/
├── Backend/
│   ├── app/                 # FastAPI routes, models, schemas, services, configuration
│   ├── tests/               # Backend tests
│   ├── uploads/             # Local user uploads (ignored by Git)
│   └── campaign_storage/    # Generated assets and exports (ignored by Git)
├── Frontend/
│   ├── src/                 # React/TypeScript application
│   ├── public/              # Static frontend assets
│   └── package.json         # Frontend scripts and dependencies
├── package.json             # Root orchestration scripts
├── package-lock.json
├── requirements.txt
└── README.md
```

Local databases, virtual environments, dependency directories, caches, build output, and uploaded/generated data are omitted from this tree.

## Prerequisites

- Python 3.11 or newer (the dependency file recommends 3.11).
- Node.js and npm compatible with the Vite version in `Frontend/package.json`.
- Windows PowerShell for the commands below.

## Setup

Clone the repository and enter its directory:

```powershell
git clone <your-repository-url> CampaignAI
cd CampaignAI
```

Create and activate a Python virtual environment, then install backend dependencies:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Install frontend dependencies:

```powershell
npm install --prefix .\Frontend
npm install
```

Copy `.env.example` to `.env` and change `SECRET_KEY` before using the app beyond local development. The app reads the listed values through `os.getenv`; the repository does not currently load `.env` automatically. To set values in the current PowerShell session, use `$env:SECRET_KEY = '...'` (and set any other required overrides the same way), or configure them in your process environment.

SQLite is created automatically at the project root by default when the backend starts. Set `DATABASE_URL` to use another SQLAlchemy-supported database. Upload and campaign storage directories are created by the backend as needed.

## Run the application

From the repository root, the root script starts both services:

```powershell
npm run dev
```

Or run them separately in two PowerShell windows:

```powershell
# Backend, from the repository root with the virtual environment activated
npm run backend
```

```powershell
# Frontend
npm run dev --prefix .\Frontend
```

The frontend is served by Vite (typically at `http://localhost:5173`). The API runs on Uvicorn's default `http://127.0.0.1:8000` address. API docs are available at `http://127.0.0.1:8000/docs`, with the OpenAPI schema at `/openapi.json`.

## Application workflow

1. Register and sign in.
2. Create or update a company profile and add brand assets.
3. Add products and product images.
4. Create campaigns, select products, and configure campaign details.
5. Review campaign history and versions, and manage or export available assets.
6. Campaign generation can be requested through the API, but currently cannot complete until a generation provider is implemented and configured.

## API overview

All application endpoints are under `/api/v1` except `/`, `/health`, and the mounted `/uploads` path. Most account, company, product, and campaign operations require the authenticated cookie session.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Health check |
| `POST` | `/api/v1/auth/signup` | Register an account |
| `POST` | `/api/v1/auth/login` | Sign in and set session cookies |
| `POST` | `/api/v1/auth/logout` | End the session |
| `GET` / `PUT` | `/api/v1/profile/me` | Read or update the current profile |
| `GET` / `POST` / `PUT` | `/api/v1/company/me` or `/api/v1/company/` | Read, create, or update company profile |
| `GET` / `POST` / `PUT` / `PATCH` / `DELETE` | `/api/v1/company/me/products` | Manage products (subroutes cover images, counts, stats, and brand assets) |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/v1/campaigns` | List, create, update, or archive campaign records (details use `/{campaign_id}`) |
| `GET` | `/api/v1/campaigns/{campaign_id}/history` | Read campaign history |
| `GET` | `/api/v1/campaigns/{campaign_id}/versions` | List campaign versions |
| `POST` | `/api/v1/campaigns/{campaign_id}/generate` | Enqueue campaign generation; provider currently unconfigured |
| `GET` | `/api/v1/campaigns/{campaign_id}/assets` | List campaign assets |
| `POST` | `/api/v1/campaigns/{campaign_id}/export` | Create a campaign export |

The complete, interactive route reference is at `/docs` while the backend is running.

## Screenshots

Add screenshots of the running application here when available. No screenshots are included yet.

## Future improvements

- Implement and configure a campaign text and image generation provider.
- Add automated brand consistency and generated-content quality checks.
- Add a production database and schema migration workflow.
- Move uploads and generated artifacts to durable object storage.
- Add a working document ingestion and RAG workflow if needed.
- Add deployment guidance, operational monitoring, and security hardening.

## Contributing

1. Create a branch for your change.
2. Keep changes focused and update documentation when behavior changes.
3. Install backend and frontend dependencies using the setup instructions.
4. Run relevant checks (`pytest` in the backend and `npm run lint` / `npm run build --prefix .\Frontend`) before opening a pull request.
5. Do not commit credentials, local databases, user uploads, generated artifacts, or environment-specific files.

## License

No license is currently specified. All rights remain with the respective copyright holder unless a license is added to the repository.
