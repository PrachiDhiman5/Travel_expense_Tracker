# 🌍 TravelTracker — Smart Expense Management

A full-stack, responsive travel expense tracking application built on computer science fundamentals. The project integrates a Node.js + Express backend powered by MongoDB Atlas with an interactive dark-themed dashboard frontend, illustrating real-world applications of core Data Structures and Algorithms (DSA).

---

## 🚀 Key Features

* **🔐 Secure Auth:** Account creation and login using bcrypt password hashing, session tokens via JSON Web Tokens (JWT), and robust database validation.
* **✈️ Trip Management:** Group expenses by specific trips with status tracking, customized budgets, and visual progress meters.
* **💱 Multi-Currency Converter:** Support for 10 currencies (USD, EUR, GBP, JPY, INR, CAD, AUD, CHF, CNY, SGD) with automated conversion back to base USD for uniform analytics.
* **📊 Visual Analytics:** Interactive visualizations displaying monthly spending charts, spending breakdowns by category, and highlights of top expenses using Chart.js.
* **🧠 DSA Visualizer:** An in-app visualizer showcasing annotated C++ code implementations for the structures used inside the app.

---

## 🧠 Data Structures & Algorithms (DSA) Implemented

| DSA Concept | Time Complexity | Application / Use Case |
| :--- | :--- | :--- |
| **Stack (LIFO)** | `O(1)` push/pop | **Expense History & Undo:** Manages the transaction log history, enabling fast, constant-time undo capabilities. |
| **Binary Search Tree (BST)** | `O(log n)` avg search/insert | **Category Management:** Organizes categories hierarchically. An in-order traversal allows sorted retrieval of all spending sections. |
| **Hash Map** | `O(1)` avg lookup | **Currency Conversion:** Holds exchange rates for all 10 currencies, enabling instant lookup and conversion logic. |
| **QuickSort** | `O(n log n)` avg sorting | **Data Organization:** Sorts user transactions by date, category, or amount instantly on the client side. |
| **Graph (directed, weighted)** | `O(V + E)` traversal | **Trip spending analysis:** Models relationships between categories and trips to optimize future budgets. |
| **Indexed Queries** | `O(log n)` search | **MongoDB Aggregation:** Replaces slow collection scans with index-optimized aggregation pipelines for real-time analytics. |

---

## 🛠️ Technology Stack

* **Frontend:** Vanilla HTML5, CSS3 Custom Properties (Design System), Vanilla JavaScript (ES6+), Chart.js
* **Backend:** Node.js, Express.js
* **Database:** MongoDB Atlas, Mongoose ODM
* **Security:** bcryptjs, JSON Web Tokens (JWT), Cors

---

## 📂 Project Structure

```
Travel expense tracker/
├── models/
│   ├── User.js             # User Schema (hashing, budget, base preferences)
│   ├── Expense.js          # Expense Schema (tags, currencies, MongoDB indexes)
│   └── Trip.js             # Trip Schema (date bounds, companions, virtual relationships)
├── routes/
│   ├── auth.js             # Auth endpoints (register, login, profile, password change)
│   ├── expenses.js         # Expense CRUD & MongoDB Aggregation analytics
│   └── trips.js            # Trip CRUD & cascade deletion management
├── middleware/
│   └── auth.js             # JWT Bearer validation middleware
├── public/                 # Static Assets
│   ├── index.html          # Clean dark-themed Landing Page
│   ├── dashboard.html      # Single Page App Dashboard
│   ├── css/
│   │   ├── style.css       # Unified modern color palette & styling utility classes
│   │   └── dashboard.css   # Layout, graphs, side panels, and responsive widgets
│   └── js/
│       ├── main.js         # API utility wrapper, auth state, shared components
│       └── dashboard.js    # Data binding, state, Chart.js integrations, search & sorting
├── server.js               # Application Entry Point & DB initialization
├── vercel.json             # Serverless configuration for Vercel
├── .gitignore              # Ignore env files and node_modules
└── package.json            # Scripts & project dependencies
```

---

## ⚙️ Local Setup Instructions

### Prerequisites
* Node.js (v16+) installed
* A MongoDB Atlas Cluster account

### Installation Steps

1. **Clone the Repository:**
   ```bash
   git clone <repository-url>
   cd Travel-expense-tracker
   ```

2. **Install Dependencies:**
   ```bash
   npm install
   ```

3. **Configure Environment Variables:**
   Create a `.env` file in the root directory and add the following keys:
   ```env
   PORT=3000
   MONGODB_URI=your_mongodb_atlas_connection_string
   JWT_SECRET=your_secure_jwt_secret_key
   NODE_ENV=development
   ```
   *(Ensure to replace the values with your credentials. Do not commit `.env` to version control.)*

4. **Run the Application:**
   * **Development Mode (Auto-restart):**
     ```bash
     npm run dev
     ```
   * **Production Mode:**
     ```bash
     npm start
     ```

5. **Access the App:**
   Open your browser and navigate to `http://localhost:3000`.
