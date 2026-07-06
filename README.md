# AnFinance
AnFinance is a personal, AI-powered financial dashboard that automates the worst part of tracking your budget: manual categorization. Instead of building more than tolerable text-matching rules for every single merchant, this website  uses ML embeddings to understand what category a transaction belongs to and automatically sorts it into the right bucket.

![1](https://github.com/anqitao5809/an_finance_ai/blob/main/images/Screenshot%202026-07-06%20113840.png)

![2](https://github.com/anqitao5809/an_finance_ai/blob/main/images/Screenshot%202026-07-06%20111818.png)

## 🚀 What It Does
### Smart CSV Parsing
You drop in a monthly bank or credit card statement file downloaded from their website, and the app instantly cleans, extracts, and processes the rows.

### AI Semantic Memory
The app converts merchant descriptions into high-dimensional math vectors right inside your browser. If it sees ANDRONICO'S or TARGET, it calculates the closest match to your previous choices and instantly tags them as Food & Dining or Shopping.

### Persistent Cloud Ledger
Once you are happy with your statement, you hit Save Ledger to Cloud. It safely syncs everything to a cloud database so your metrics and spending graphs stay saved when you refresh or close the tab.

### Dynamic Visuals
Generates clean breakdown charts so you can see exactly where your money is going across custom categories.

## 🛠️ Tech Stack & Tools Used
### Framework & UI
Next.js 14 (App Router), React, and TypeScript for a fast, component-driven user interface.

### Database & Cloud Execution
Supabase (PostgreSQL) handles the backend. It stores transaction data and runs internal vector math functions.

### On-Device Machine Learning
Used @xenova/transformers paired with onnxruntime-web (WebAssembly) to generate text embeddings locally in the browser, completely skipping expensive server-side AI processing.

### Mathematics Under the Hood
Implemented Cosine Distance algorithms in the database layer to check how closely related a new transaction string is to a historical user-defined rule.

### Data Visualization
Built interactive data visualizations using Recharts to display real-time financial tracking graphs.

### Deployment & Hosting
Deployed as a serverless web app on Vercel

## ⚙️ Local Development Setup
To get this running on your local machine:

### Clone the repo (Terminal)
```Bash
git clone https://github.com/anqitao5809/AnFinance_ai.git
cd AnFinance_ai
```
### Install dependencies (Terminal)

```Bash
npm install
```
### Set up your environment keys:
Create a .env.local file in the root folder and drop in your Supabase project credentials:

```Code snippet
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```
### Boot up the server:

```Bash
npm run dev
```
Open http://localhost:3000 to start tracking!

⚠️ Developer Note: This project was architected strictly as a single-user, local-first portfolio prototype for personal expense analysis. Because database interactions handle transactions globally across a shared pool, it is designed for private local hosting rather than public production distribution.
