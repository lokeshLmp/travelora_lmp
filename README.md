 
<div align="center">

# ✈️ TRAVELORA

### SMART TRAVEL. SEAMLESS JOURNEYS.

**A Java-powered travel discovery and booking platform built to bring the entire travel experience together.**

<br/>

[![Live Website](https://img.shields.io/badge/🌐_EXPLORE_LIVE_TRAVELORA-0B1F33?style=for-the-badge&logoColor=white)](https://travelora-2-0.onrender.com)
[![GitHub](https://img.shields.io/badge/VIEW_SOURCE_CODE-2F80ED?style=for-the-badge&logo=github&logoColor=white)](https://github.com/lokeshLmp/travelora_lmp)

<br/>

**Discover. Compare. Book. Explore.**

*Your next journey starts here.*

</div>

---

<div align="center">

## 🌍 YOUR JOURNEY, PLANNED IN ONE PLACE.

**Travelora** is a modern, centralized travel booking platform designed to simplify how people discover destinations, explore holiday packages, compare accommodation options and manage their bookings.

Built around a **Java Spring Boot booking engine**, Travelora combines a polished travel experience with structured backend services, secure booking workflows and persistent database storage.

<br/>

[**✦ OPEN TRAVELORA AND EXPLORE THE EXPERIENCE →**](https://travelora-2-0.onrender.com)

</div>

---

## ✨ The Travelora Experience

<table>
<tr>
<td width="50%" valign="top">

### 🧭 Discover Destinations

Explore destinations across different travel categories, discover attractions and find places that match your interests.

</td>
<td width="50%" valign="top">

### 🏝️ Explore Holiday Packages

Browse curated travel packages with detailed itineraries, accommodation options and transparent pricing.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🏨 Find Your Stay

Discover hotels with location-based search, ratings and amenity filters.

</td>
<td width="50%" valign="top">

### ✈️ Plan Your Journey

Choose travel dates, destinations, travellers and budgets through a centralized search experience.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 💳 Seamless Booking

Complete a structured multi-step reservation workflow with passenger details, pricing and simulated payment.

</td>
<td width="50%" valign="top">

### 🎫 Manage Your Trips

Access booking confirmations, travel details and downloadable booking vouchers from one place.

</td>
</tr>
</table>

---

## 💎 What Makes Travelora Special?

### 01 — A complete booking experience

A structured seven-step booking journey:

1. Package and room selection.
2. Travel dates and guest selection.
3. Lead traveller and passenger details.
4. Booking review and optional travel insurance.
5. Simulated payment through UPI, Card or Net Banking.
6. Booking processing and status handling.
7. Confirmation with a unique booking reference and voucher.

### 02 — Transparent pricing

Travelora provides an itemized booking breakdown that can include:

- Package price and traveller count.
- Accommodation upgrades.
- Travel insurance.
- Applicable taxes.
- Convenience charges.
- Promotional discounts.
- Final payable amount.

### 03 — User account and travel management

- User registration and authentication.
- Personal profile management.
- Wishlist and saved travel options.
- Upcoming, completed and cancelled trips.
- Booking confirmation and voucher access.

### 04 — Administration dashboard

A dedicated administrative experience featuring:

- Booking and user metrics.
- Revenue and booking analytics.
- Monthly booking trends.
- Popular destination insights.
- Travel package inventory management.

---

## ☕ Java-Powered Booking Engine

<div align="center">

### JAVA SPRING BOOT IS AT THE HEART OF TRAVELORA'S BOOKING SYSTEM.

</div>

The booking service is developed using Java and Spring Boot, providing a structured backend for validating, processing and persisting travel reservations.

| Component | Responsibility |
|---|---|
| Java Spring Boot | Core booking business logic and REST APIs |
| Booking Controller | Receives and processes booking requests |
| Booking Service | Validates booking data and manages booking operations |
| Booking Repository | Handles database persistence and retrieval |
| Spring Data MongoDB | Connects the Java service to MongoDB |
| Bean Validation | Validates incoming booking information |
| Global Exception Handler | Provides consistent API error responses |

### Core booking capabilities

- Server-side booking validation.
- Unique booking ID generation.
- Persistent MongoDB booking records.
- Booking retrieval by booking ID and user.
- Idempotent booking request handling.
- Duplicate request and conflict protection.
- Booking status and recovery support.
- Structured API error responses.
- Protected internal communication between backend services.

**The Java booking service is responsible for authoritative booking creation and persistence.**

---

## 🛠️ Technology Stack

<div align="center">

### Backend

![Java](https://img.shields.io/badge/Java-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)

### Frontend

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)

### Database and Tools

![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Maven](https://img.shields.io/badge/Maven-C71A36?style=for-the-badge&logo=apachemaven&logoColor=white)
![Git](https://img.shields.io/badge/Git-F05032?style=for-the-badge&logo=git&logoColor=white)
![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)

</div>

---

## 🏗️ System Overview

Travelora uses a service-based architecture:

| Layer | Technology | Purpose |
|---|---|---|
| User Interface | React | Travel discovery and booking experience |
| API Gateway | Node.js + Express | Authentication, application APIs and request forwarding |
| Booking Engine | Java + Spring Boot | Booking validation, processing and persistence |
| Database | MongoDB | Stores booking and application data |

**Booking request lifecycle:**

`React → Node.js API → Java Spring Boot → MongoDB`

The Java service generates the booking reference and persists the reservation. The frontend receives the resulting booking information through the backend.

---

## 📂 Project Structure

```text
travelora_lmp/
│
├── client/                       # React frontend
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── layouts/
│   │   ├── hooks/
│   │   ├── services/
│   │   └── utils/
│   └── package.json
│
├── server/                       # Node.js API
│   ├── routes/
│   ├── controllers/
│   ├── models/
│   ├── middleware/
│   ├── services/
│   └── server.js
│
├── booking-service/              # Java Spring Boot service
│   ├── src/
│   │   ├── main/
│   │   │   ├── java/
│   │   │   └── resources/
│   │   └── test/
│   ├── Dockerfile
│   ├── pom.xml
│   └── mvnw.cmd
│
├── scripts/
├── package.json
└── README.md
```

---

## 🚀 Run Travelora Locally

### Prerequisites

- Node.js and npm.
- Java JDK 25.
- Git.
- MongoDB Atlas account or local MongoDB.
- Visual Studio Code (recommended).

### 1. Clone the repository

```bash
git clone https://github.com/lokeshLmp/travelora_lmp.git
cd travelora_lmp
```

### 2. Install dependencies

```powershell
npm install
npm --prefix client install
npm --prefix server install
```

### 3. Configure environment variables

Create local environment files using the provided examples:

```powershell
Copy-Item server\.env.example server\.env
Copy-Item booking-service\.env.example booking-service\.env
```

Configure the required environment variables locally.

**Important:** Never commit `.env` files, database connection strings, passwords, JWT secrets or other credentials to GitHub.

### 4. Start the Java booking service

```powershell
cd booking-service
.\mvnw.cmd spring-boot:run
```

The Java service runs locally on port `8081`.

Health endpoint:

```text
http://localhost:8081/api/java/health
```

Database health endpoint:

```text
http://localhost:8081/api/java/health/db
```

### 5. Start the Node.js backend

Open another terminal:

```powershell
cd server
npm run dev
```

### 6. Start the React frontend

Open another terminal:

```powershell
cd client
npm run dev
```

Open the local Vite URL shown in your terminal.

---

## 🧪 Testing and Verification

### Java booking service

```powershell
cd booking-service
.\mvnw.cmd clean test
```

### Java production package

```powershell
.\mvnw.cmd clean package
```

### Node.js syntax checks

```powershell
node --check server.js
node --check routes\javaBookings.js
```

### Frontend production build

```powershell
cd client
npm run build
```

---

## 🔐 Security and Reliability

Travelora incorporates backend safeguards designed to protect booking operations and application data.

- Server-side validation of booking requests.
- Protected internal service communication.
- Strict internal gateway authentication.
- Secure handling of environment-based secrets.
- Idempotency and duplicate request protection.
- Structured exception handling.
- No database credentials embedded in frontend code.
- Booking recovery and status verification.
- Database-backed authentication and role-based access control (no hardcoded credentials or demo administrator accounts).
- Strict HS256 JWT validation with required expiration/claims, active database user verification, and production startup failure if `JWT_SECRET` is missing or under 32 characters.
- Optional traveler-only demo mode is disabled by default and unconditionally rejected when `NODE_ENV=production`.

> Payment processing is currently simulated for academic demonstration purposes. Travelora does not claim to process real financial transactions.

---

## 🌐 Live Project

<div align="center">

### YOUR NEXT ADVENTURE IS ONE CLICK AWAY.

Explore the live Travelora platform and experience the complete travel discovery and booking interface.

<br/>

[![EXPLORE TRAVELORA](https://img.shields.io/badge/EXPLORE_THE_LIVE_WEBSITE-FF8A3D?style=for-the-badge&logo=googlechrome&logoColor=white)](https://travelora-2-0.onrender.com)

<br/>

**Live Website:** https://travelora-2-0.onrender.com

**Source Code:** https://github.com/lokeshLmp/travelora_lmp

</div>

---

## 👨‍💻 Developer

<div align="center">

### LOKESH PATIL

**BE — Information Technology**

Full-Stack Developer | Java | Spring Boot | Web Development

Building applications that combine thoughtful design, reliable engineering and practical problem-solving.

[![GitHub](https://img.shields.io/badge/GitHub-lokeshLmp-181717?style=for-the-badge&logo=github)](https://github.com/lokeshLmp)

[![LinkedIn](https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=for-the-badge&logo=linkedin)](https://linkedin.com/in/lokesh-patil-548267331/)

</div>

---

<div align="center">

### ✈️ TRAVELORA

**Plan less. Travel more.**

*Designed to make every journey feel simpler, smarter and more seamless.*

<br/>

⭐ If you find this project interesting, consider giving the repository a star!

**© 2027 Lokesh Patil. All Rights Reserved.**

</div>
