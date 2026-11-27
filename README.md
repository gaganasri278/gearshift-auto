# GearShift Auto — Vehicle Service Booking & Workshop Platform

A production-quality digital automotive service booking, workshop floor operations, and invoicing platform built with Python (Flask + SQLAlchemy) and React 18 (Vite + Tailwind CSS).

---

## 1. Project Overview & Architecture

GearShift Auto is engineered to manage modern automotive service centers end-to-end across three distinct user roles:
1. **Vehicle Owners (Customers):** Digital garage registry, multi-service appointment scheduling with live workshop slot capacity, odometer management, live repair stage tracking, and commercial tax invoices with online and offline settlement.
2. **Workshop Staff & Technicians:** Intake queue, job card workbench, mechanic assignment, replacement parts catalog, technician labour logging, repair stage transitions, and offline cash/card counter billing.
3. **Workshop Administrators:** Executive dashboard, live revenue aggregation, customer directory, technician management, service catalog pricing in Indian Rupees (₹), and master billing ledger audits.

### Architecture Diagram
```
[ React 18 + Vite + Tailwind Client ]
                │
         HTTP / REST / JWT
                ▼
      [ Flask 3.x WSGI App ]
  ├── Modular Blueprints (auth, vehicles, services, bookings, workshop, admin, invoices, notifications)
  ├── SQLAlchemy Relational ORM (12 Models, Decimal monetary precision)
  ├── Concurrency-Safe Slot Capacity Controller (SlotLock with transaction locking)
  └── Pure ReportLab Commercial PDF Invoice Generator (CGST/SGST/IGST tax routing)
                │
                ▼
   [ MySQL 8.x / SQLite DB ]
```

---

## 2. Key Technology Stack

- **Backend:** Python 3.12, Flask 3.1, Flask-SQLAlchemy, Flask-Migrate (Alembic), Flask-JWT-Extended, Flask-CORS, ReportLab (Commercial PDF Generation), PyMySQL, Gunicorn (Production WSGI).
- **Frontend:** React 18, Vite 8, Tailwind CSS, React Router v6, Axios, Lucide React Icons.
- **Monetary Precision:** Python `Decimal` across all monetary calculations (`ROUND_HALF_UP` to 2 decimal places), formatted in Indian numbering (`₹`, `en-IN`, `formatINR`).
- **Database Compatibility:** Full dual-engine support for **MySQL 8.x** (with transactional `SELECT FOR UPDATE` and InnoDB foreign keys) and SQLite (with batch migration rendering).

---

## 3. Directory Structure

```
vehicle-service-booking/
├── backend/
│   ├── app/
│   │   ├── models/            # Relational models (User, Vehicle, Booking, JobCard, Invoice, Notification, etc.)
│   │   ├── routes/            # Blueprint endpoints (auth, vehicles, services, bookings, workshop, admin, invoices, notifications)
│   │   ├── services/          # Gateway abstractions (payment_service.py)
│   │   ├── utils/             # Helpers (auth.py, pdf_generator.py, notifications.py)
│   │   ├── config.py          # Environment configuration
│   │   └── cli.py             # Seed commands (seed-admin, seed-catalog)
│   ├── migrations/            # Alembic schema migration versions
│   ├── tests/                 # Full test suite (75 passing unit/integration tests)
│   ├── wsgi.py                # Production WSGI entry point
│   ├── gunicorn.conf.py       # Production server configuration
│   ├── run.py                 # Development runner
│   └── requirements.txt       # Python dependencies
├── frontend/
│   ├── src/
│   │   ├── components/        # Layout (Navbar, Sidebar, Footer), Auth, Common modals
│   │   ├── context/           # AuthContext, ToastContext
│   │   ├── pages/             # Customer, Staff, Admin, and Auth pages
│   │   ├── services/          # API client services
│   │   └── utils/             # currency.js (en-IN formatting)
│   ├── package.json           # Node dependencies
│   └── vite.config.js         # Vite configuration
└── README.md
```

---

## 4. Installation & Local Setup

### Prerequisites
- Python 3.10+
- Node.js 18+ and npm
- (Optional for MySQL production) MySQL 8.0+

### Backend Setup
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env
```

### Database Initialization & Migrations
```powershell
# Run database migrations to apply latest schema
flask db upgrade

# Seed initial Administrator account (default: admin@gearshift.com / AdminSecure@2026)
flask seed-admin

# Seed standard automotive service catalog
flask seed-catalog
```

### Frontend Setup
```powershell
cd ../frontend
npm install
```

---

## 5. Running the Application

### Development Servers
```powershell
# Terminal 1: Backend Development Server (Port 5000)
cd backend
.\venv\Scripts\python.exe run.py

# Terminal 2: Frontend Vite Server (Port 5173)
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://localhost:5173` in your browser.

---

## 6. Running Tests

```powershell
cd backend
.\venv\Scripts\python.exe -m unittest discover tests -v
```
All **75 tests** across 7 test suites verify RBAC, concurrency, vehicle constraints, technician stages, invoice generation, tax splits, and notifications.

---

## 7. Production Deployment Preparation

### WSGI Server (Gunicorn)
Run using the production WSGI entry point:
```bash
cd backend
gunicorn -c gunicorn.conf.py wsgi:app
```

### Frontend Static Build
```bash
cd frontend
npm run build
```
Production assets are generated in `frontend/dist/`. Serve via Nginx, Caddy, or Cloudflare Pages.

---

## 8. Verified Credentials & Demonstration Accounts

- **Administrator:** `admin@gearshift.com` / `AdminSecure@2026`
- **Workshop Staff:** `staff@gearshift.com` / `StaffPass123`
- **Customer:** Public registration via `/register` or quick demo login.

---

## 9. Security & Regulatory Compliance

- **Authentication:** Salted PBKDF2:SHA256 password hashing; JWT Bearer tokens with 12-hour expiration and strict role claim verification.
- **Payment Verification:** Cryptographic HMAC-SHA256 verification against merchant secrets; unconfigured development environments reject simulated payments and guide users to authorized counter settlement.
- **Tax Compliance:** Dynamic 18% GST calculation supporting intrastate (CGST 9% + SGST 9%) vs interstate (IGST 18%) routing based on vehicle registration plate prefixes.
