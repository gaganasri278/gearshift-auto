# GEARSHIFT AUTO — RENDER DEPLOYMENT GUIDE
**Target System:** GearShift Auto (Automotive Workshop & Service Booking Platform)  
**Project Path:** `C:\Users\gagan\.gemini\antigravity\scratch\vehicle-service-booking`  
**Deployment Platform:** Render (render.com)  
**Target Architecture:** Python WSGI (Gunicorn) Web Service + React/Vite Static Site + External Persistent MySQL 8 Database  

---

## 1. ARCHITECTURE OVERVIEW

GearShift Auto is prepared for production hosting on Render using a decoupled two-tier architecture backed by a persistent external MySQL 8 InnoDB database:

```mermaid
graph LR
    ClientBrowser[Client Web Browser] -->|HTTPS| FrontendStatic[Render Static Site: gearshift-frontend]
    FrontendStatic -->|Axios API Calls| BackendAPI[Render Web Service: gearshift-backend Gunicorn]
    BackendAPI -->|PyMySQL TLS/SSL| MySQLDB[(Persistent MySQL 8 Database)]
    BackendAPI -->|HMAC SHA-256| RazorpayAPI[Razorpay Payment Gateway]
```

### Key Components:
1. **Backend Web Service (`gearshift-backend`):**
   - **Runtime:** Python 3.12+ with Flask 3.0.3.
   - **Production Server:** Gunicorn multi-threaded worker model (`gthread` with 4 workers, 2 threads per worker, 120s timeout) defined in `gunicorn.conf.py`.
   - **Entrypoint:** `wsgi.py` exporting WSGI callable `app`.
   - **Database ORM & Migrations:** SQLAlchemy 2.0 with Flask-Migrate (Alembic) applying migrations automatically via `flask db upgrade`.
2. **Frontend Static Site (`gearshift-frontend`):**
   - **Runtime:** React 19 + Tailwind CSS + Lucide Icons bundled with Vite 8.4.0.
   - **Routing:** Client-side React Router (SPA) with automatic Render rewrite (`/*` $\rightarrow$ `/index.html`).
   - **Dynamic API Target:** Injected at build time via `VITE_API_BASE_URL`.
3. **Persistent Database (MySQL 8 InnoDB):**
   - **Architecture Preservation:** MySQL 8 InnoDB engine is strictly preserved. SQLite and PostgreSQL are **NOT** used in production.
   - **Connection Pool:** `pool_size: 10`, `max_overflow: 20`, `pool_recycle: 280`, `pool_pre_ping: True` to handle connection timeouts.

---

## 2. DEPLOYMENT PREREQUISITES & STATUS

### Current Infrastructure Status:
* [x] **Git Repository Configured:** Connected to remote `https://github.com/gaganasri278/gearshift-auto.git` on branch `main`.
* [x] **Persistent MySQL 8 Instance:** Provisioned via Aiven for MySQL with SSL/TLS encryption.
* [x] **Render Configuration:** Blueprint `render.yaml` configured with `plan: free` for backend Web Service and free Static Site with SPA client routing.
* [ ] **Render Blueprint Deployment:** Connect repository on [dashboard.render.com](https://dashboard.render.com) and supply runtime environment parameters.

> [!NOTE]
> **Runtime Parameters Provided in Render Dashboard:**
> 1. **`DATABASE_URL`:** Your Aiven MySQL 8 connection URI (e.g. `mysql+pymysql://avnadmin:***@<host>:<port>/defaultdb?ssl-mode=REQUIRED`).
> 2. **`CORS_ORIGINS`:** Set to your Render frontend static site domain once generated (e.g. `https://gearshift-frontend.onrender.com`).
> 3. **`VITE_API_BASE_URL`:** Fully qualified backend URL with `/api/v1` prefix (e.g. `https://gearshift-backend.onrender.com/api/v1`).
> 4. **`SECRET_KEY` & `JWT_SECRET_KEY`:** Render will auto-generate secure 256-bit random keys (`generateValue: true`).
> 5. **Live Razorpay Credentials (Optional):** Required only if enabling live customer online card/UPI payments in production. Offline payment recording (cash/UPI/POS) remains active without keys.

---

## 3. PERSISTENT MYSQL 8 HOSTING & CONNECTIVITY

### 3.1 Why MySQL 8 Is Preserved
GearShift Auto's relational schema utilizes MySQL-specific features:
- Explicit foreign keys with cascading actions (`CASCADE` on job card parts, notifications; `SET NULL` on vehicle relations).
- Concurrency control via `with_for_update()` row-level locks on `SlotLock` tables.
- Precision monetary columns defined as `DECIMAL(10, 2)` (SQLAlchemy `db.Numeric(10, 2)`).
- Alembic database migration history calibrated for MySQL InnoDB table alterations.

### 3.2 Recommended Cloud MySQL Providers
| Provider | Plan / Tier | Features | Connection URI Example |
| :--- | :--- | :--- | :--- |
| **Aiven for MySQL** | Free / Startup | Automatic TLS certificates, automated backups | `mysql://avnadmin:pwd@mysql-xxx.aivencloud.com:12345/defaultdb` |
| **DigitalOcean** | Managed MySQL | Auto-scaling, connection pooler, standby nodes | `mysql+pymysql://doadmin:pwd@db-mysql-xxx.db.ondigitalocean.com:25060/defaultdb?ssl_ca=ca-certificate.crt` |
| **AWS RDS** | db.t4g.micro | Enterprise Multi-AZ, VPC peering | `mysql+pymysql://admin:pwd@gearshift.c123.ap-south-1.rds.amazonaws.com:3306/gearshift_db` |
| **PlanetScale** | Scaled MySQL | Serverless branching, zero-downtime schema changes | `mysql+pymysql://user:pwd@aws.connect.psdb.cloud/gearshift?ssl_mode=verify_identity` |

### 3.3 Database Connection URL Format
Render requires the connection string in the `DATABASE_URL` environment variable:
```text
mysql+pymysql://<DB_USER>:<DB_PASSWORD>@<DB_HOST>:<DB_PORT>/<DB_NAME>?charset=utf8mb4
```
*Note: The application's `backend/app/config.py` automatically detects and normalizes `mysql://` to `mysql+pymysql://` for driver compatibility.*

### 3.4 Aiven MySQL SSL/TLS Certificate Configuration on Render
Aiven MySQL requires mandatory TLS encryption. PyMySQL and SQLAlchemy enforce strict certificate verification and hostname validation against Aiven's Root/Project CA certificate.

#### Step 1: Download Aiven's CA Root Certificate
1. Log into your [Aiven Console](https://console.aiven.io/).
2. Select your MySQL service.
3. In the **Overview** tab under **Connection information**, locate **CA Certificate**.
4. Click **Download CA certificate** (downloads as `ca.pem`).

#### Step 2: Add `ca.pem` as a Render Secret File
Render provides secure filesystem mounting for certificates via Secret Files:
1. In the [Render Dashboard](https://dashboard.render.com), open the `gearshift-backend` service.
2. Navigate to the **Environment** tab.
3. Scroll down to the **Secret Files** section.
4. Click **Add Secret File**.
5. Set **Filename** to `ca.pem`. Render automatically mounts this file at `/etc/secrets/ca.pem`.
6. Paste the entire contents of the downloaded `ca.pem` (including `-----BEGIN CERTIFICATE-----` and `-----END CERTIFICATE-----`), or upload the file.
7. Click **Save Changes**.

#### Step 3: Configure `DATABASE_URL`
Set `DATABASE_URL` in the Render Environment tab to your Aiven MySQL Service URI:
```text
mysql://avnadmin:<password>@<host>:<port>/defaultdb
```
*(Note: The backend's `normalize_database_url` automatically converts `mysql://` to `mysql+pymysql://`, automatically strips any incompatible `?ssl-mode=REQUIRED` parameter, and attaches `ssl_ca=/etc/secrets/ca.pem` with `ssl_check_hostname=true` to guarantee strict hostname verification and certificate validation).*

#### Safe-Failure Security Guarantee:
If the CA certificate file is missing at `/etc/secrets/ca.pem` in production, GearShift Auto aborts startup immediately with a clear `FileNotFoundError`, guaranteeing that unencrypted or unverified database connections can never occur.

---

## 4. ENVIRONMENT VARIABLES MATRIX

### 4.1 Backend Service Environment Variables (`gearshift-backend`)

| Variable Name | Required? | Default / Generated | Description & Production Example |
| :--- | :---: | :---: | :--- |
| `FLASK_ENV` | **YES** | `production` | Set to `production` to activate production configuration, disable debug mode, and enforce strict secrets checking. |
| `PORT` | **YES** | Auto-injected by Render | Render automatically sets this to `10000`. Handled automatically in `gunicorn.conf.py`. |
| `SECRET_KEY` | **YES** | Generate in Render | High-entropy session secret ($\ge 32$ chars). Generate via `openssl rand -hex 32`. |
| `JWT_SECRET_KEY` | **YES** | Generate in Render | High-entropy JWT signing key ($\ge 32$ chars). Generate via `openssl rand -hex 32`. |
| `DATABASE_URL` | **YES** | *None* | Full PyMySQL connection URI pointing to your external MySQL 8 instance. |
| `USE_SQLITE_FALLBACK`| **YES** | `False` | **Must be set to `False`** in production to guarantee that the application only connects to MySQL. |
| `CORS_ORIGINS` | **YES** | `http://localhost:5173` | Comma-separated list of allowed frontend domains, e.g.: `https://gearshift-frontend.onrender.com`. Trailing slashes are automatically handled. |
| `GUNICORN_WORKERS` | NO | `4` | Number of Gunicorn worker processes. Default: 4. |
| `GUNICORN_THREADS` | NO | `2` | Number of threads per Gunicorn worker. Default: 2. |
| `GUNICORN_TIMEOUT` | NO | `120` | Worker timeout in seconds. Default: 120. |
| `LOG_LEVEL` | NO | `info` | Gunicorn log verbosity: `info`, `warning`, `error`. |
| `WORKSHOP_NAME` | NO | `GearShift Auto Workshop` | Branding name appearing on invoices and customer communications. |
| `WORKSHOP_STATE` | NO | `KA` | Workshop jurisdiction state code (e.g. `KA`, `MH`, `DL`) for CGST/SGST vs IGST calculation. |
| `DEFAULT_TAX_TYPE` | NO | `intrastate` | `intrastate` (CGST 9% + SGST 9%) or `interstate` (IGST 18%). |
| `WORKSHOP_SLOT_CAPACITY` | NO | `3` | Maximum concurrent vehicles per booking slot window. |
| `RAZORPAY_KEY_ID` | OPTIONAL | *Blank* | Razorpay API Key ID (`rzp_live_...` or `rzp_test_...`). |
| `RAZORPAY_KEY_SECRET` | OPTIONAL | *Blank* | Razorpay API Key Secret. |
| `RAZORPAY_WEBHOOK_SECRET` | OPTIONAL | *Blank* | Secret for validating webhook callbacks from payment gateway. |

### 4.2 Frontend Static Site Environment Variables (`gearshift-frontend`)

| Variable Name | Required? | Description & Production Example |
| :--- | :---: | :--- |
| `VITE_API_BASE_URL` | **YES** | Fully qualified URL to the deployed backend API with the `/api/v1` prefix.<br>Example: `https://gearshift-backend.onrender.com/api/v1` |

---

## 5. STEP-BY-STEP DEPLOYMENT INSTRUCTIONS

### Option A: 1-Click Blueprint Deployment via `render.yaml` (Recommended)

1. **Commit & Push to GitHub:**
   Ensure `render.yaml` and deployment configurations are pushed to GitHub:
   ```bash
   git add .
   git commit -m "chore: configure free-tier Render deployment and startup sequencing"
   git push origin main
   ```
2. **Log into Render:**
   Navigate to [dashboard.render.com](https://dashboard.render.com).
3. **Create New Blueprint:**
   Click **New +** $\rightarrow$ **Blueprint**.
4. **Connect Repository:**
   Select your GearShift Auto repository. Render will automatically parse [render.yaml](file:///C:/Users/gagan/.gemini/antigravity/scratch/vehicle-service-booking/render.yaml).
5. **Configure Prompted Variables:**
   Render will ask for values marked with `sync: false`:
   - `DATABASE_URL`: Paste your MySQL 8 connection string.
   - `CORS_ORIGINS`: Set to your frontend static site URL (e.g. `https://gearshift-frontend.onrender.com`).
   - `VITE_API_BASE_URL`: Set to `https://gearshift-backend.onrender.com/api/v1`.
6. **Deploy:**
   Click **Apply**. Render will automatically:
   - Build and start the Python backend web service.
   - Run `flask db upgrade`, `flask seed-catalog`, and `flask seed-admin` on startup before launching Gunicorn.
   - Build and publish the React static site with SPA routing rules.

---

### Option B: Manual Dashboard Deployment

If you prefer configuring services manually in the Render dashboard:

#### Step 1: Deploy Backend Web Service
1. Click **New +** $\rightarrow$ **Web Service**.
2. Select your repository.
3. Configure settings:
   - **Name:** `gearshift-backend`
   - **Region:** Frankfurt (EU) or Singapore (Asia) — *choose the region closest to your MySQL database*.
   - **Root Directory:** `backend`
   - **Runtime:** `Python 3`
   - **Build Command:** `pip install --upgrade pip && pip install -r requirements.txt`
   - **Start Command:** `flask db upgrade && flask seed-catalog && flask seed-admin && gunicorn -c gunicorn.conf.py wsgi:app`
   - **Instance Type:** Free ($0/month — no credit card required).
   *(Note: Pre-deploy commands are only available on paid instances. On Render Free tier, running `flask db upgrade && flask seed-catalog && flask seed-admin` in the start command ensures migrations, idempotent catalog seeding, and secure initial administrator bootstrap run automatically on every launch at zero cost without requiring the paid Render Shell).*
4. Add Environment Variables (from Section 4.1):
   - `FLASK_ENV=production`
   - `USE_SQLITE_FALLBACK=False`
   - `SECRET_KEY=<your-secret>`
   - `JWT_SECRET_KEY=<your-jwt-secret>`
   - `DATABASE_URL=<your-mysql-connection-string>`
   - `CORS_ORIGINS=https://gearshift-frontend.onrender.com`
   - `INITIAL_ADMIN_EMAIL=<your-admin-email>`
   - `INITIAL_ADMIN_PASSWORD=<your-strong-admin-password>`
   - `INITIAL_ADMIN_NAME=Workshop Administrator`
   - `INITIAL_ADMIN_PHONE=+1-555-0199`
5. Click **Create Web Service**. Note the assigned URL (e.g. `https://gearshift-backend.onrender.com`).

#### Step 2: Deploy Frontend Static Site
1. Click **New +** $\rightarrow$ **Static Site**.
2. Select your repository.
3. Configure settings:
   - **Name:** `gearshift-frontend`
   - **Root Directory:** `frontend`
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
4. Add Client-Side Redirects/Rewrites (CRITICAL for React Router):
   - Click **Redirects/Rewrites**.
   - **Type:** `Rewrite`
   - **Source:** `/*`
   - **Destination:** `/index.html`
5. Add Environment Variable:
   - `VITE_API_BASE_URL`: `https://gearshift-backend.onrender.com/api/v1`
6. Click **Create Static Site**.

---

## 6. POST-DEPLOYMENT VERIFICATION & CHECKLIST

Once deployment completes, execute the following verification steps:

### 1. Health Probe
Open the health check URL in your browser or terminal:
```bash
curl -i https://gearshift-backend.onrender.com/api/v1/health
```
**Expected Response (HTTP 200):**
```json
{
  "database_target": "MySQL (Production Engine)",
  "environment": "production",
  "service": "Vehicle Service Booking Backend API",
  "status": "healthy",
  "version": "1.0.0"
}
```

### 2. Verify Database Migrations
In the Render Backend Dashboard, inspect the deployment logs to confirm Alembic migration execution:
```text
INFO [alembic.runtime.migration] Context impl MySQLImpl.
INFO [alembic.runtime.migration] Running upgrade -> f57acabb50d4
```

### 3. Seed Production Catalog Data
If your remote MySQL database is newly created and empty, populate the official service catalog using the Render Web Service **Shell** tab:
```bash
flask seed-catalog
```
*(Alternatively, you can run `flask seed-db` or `python seed_catalog.py` in the Shell tab. The seeding process is strictly idempotent: it only inserts missing categories and services, never alters existing IDs, and never modifies customer, vehicle, booking, or payment data).*

**Expected Shell Output:**
```text
Executing idempotent catalog seeding in 'production' environment...
  [+] Created Category: 'Periodic Maintenance Service' (ID: 1)
      [+] Created Service: 'Basic General Service' - Base Price: INR 1499.00
      [+] Created Service: 'Comprehensive Full Service' - Base Price: INR 4999.00
  [+] Created Category: 'Brake & Suspension Systems' (ID: 2)
      [+] Created Service: 'Front Brake Pad Replacement' - Base Price: INR 2450.00
      [+] Created Service: 'Complete Brake System Overhaul' - Base Price: INR 6500.00
  [+] Created Category: 'Diagnostics & Electrical' (ID: 3)
      [+] Created Service: 'OBD-II Computer Diagnostic Scan' - Base Price: INR 899.00
      [+] Created Service: 'Battery & Alternator Health Check' - Base Price: INR 499.00

Seeding completed successfully:
  - Categories created:  3
  - Services created:    6
```

### 4. End-to-End Workflow Check
1. Open `https://gearshift-frontend.onrender.com`.
2. Register a customer account (`Password >= 8 characters`).
3. Add a vehicle with VIN, registration number, and odometer reading.
4. Book an appointment slot.
5. Log in as an administrator (or workshop staff) and verify job card creation.
6. Verify completed invoice generation and PDF download.

---

## 7. SECRETS SANITIZATION AUDIT

The project `.gitignore` has been audited and updated to prevent accidental credential leakage:
- Excludes `.env`, `backend/.env`, `frontend/.env`, `*.local`.
- Excludes SSL keys and certificates (`*.pem`, `*.key`, `*.cert`, `*.crt`).
- Excludes SQLite database files (`*.db`, `*.sqlite`, `backend/instance/`).
- Excludes node modules and build artifacts (`node_modules/`, `dist/`).

---
**Report Certified By:** Antigravity Autonomous Deployment Core  
**Readiness Status:** READY FOR RENDER BLUEPRINT CREATION (GitHub & Aiven MySQL Configured)
