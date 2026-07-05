'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from 'recharts';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseAnonKey);

interface Transaction {
  id: string | number;
  date: string;
  description: string;
  amount: number;
  category: string;
  isProcessing?: boolean;
}

interface ChartItem {
  name: string;
  value: number;
}

const CATEGORIES = [
  'Food & Dining',
  'Transportation',
  'Rent/Housing',
  'Income',
  'Entertainment',
  'Shopping',
  'Uncategorized',
];
const COLORS = [
  '#FF6B6B',
  '#4DABF7',
  '#51CF66',
  '#FCC419',
  '#A855F7',
  '#FF922B',
  '#CED4DA',
];

export default function Dashboard() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loadingMsg, setLoadingMsg] = useState<string>('');
  const [syncStatus, setSyncStatus] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load historical ledger entries on boot
  useEffect(() => {
    async function loadSavedLedger() {
      if (!supabaseUrl) return;
      setLoadingMsg('Fetching historical database ledger...');
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .order('date', { ascending: false });

      if (data && !error && data.length > 0) {
        const mapped = data.map((row) => {
          const [year, month, day] = row.date.split('-');
          return { ...row, date: `${month}/${day}/${year}` };
        });
        setTransactions(mapped);
      }
      setLoadingMsg('');
    }
    loadSavedLedger();
  }, []);

  const isValidDate = (str: string) =>
    /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(str.trim());

  const handleCSVFileParse = async (file: File) => {
    setLoadingMsg('AnFinance engine parsing new entries...');
    const reader = new FileReader();

    reader.onload = async (e) => {
      const text = e.target?.result as string;
      if (!text) return;

      const lines = text.split(/\r?\n/);
      const tempRows: Omit<Transaction, 'category'>[] = [];

      lines.forEach((line) => {
        const columns =
          line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g) || line.split(',');
        if (columns && columns.length >= 3) {
          const cleanDate = columns[0]?.replace(/["']/g, '').trim() || '';
          const cleanDesc = columns[1]?.replace(/["']/g, '').trim() || '';
          const cleanAmountStr =
            columns[2]?.replace(/["']/g, '').replace(/,/g, '').trim() || '';
          const cleanAmount = parseFloat(cleanAmountStr);

          if (isValidDate(cleanDate) && !isNaN(cleanAmount)) {
            if (
              cleanDesc.toLowerCase().includes('beginning balance') &&
              cleanAmountStr === ''
            )
              return;

            // Generate a truly unique temp tracking timestamp key
            const uniqueId = `new-${Date.now()}-${Math.random()
              .toString(36)
              .substr(2, 9)}`;
            tempRows.push({
              id: uniqueId,
              date: cleanDate,
              description: cleanDesc,
              amount: cleanAmount,
            });
          }
        }
      });

      const newProcessedRows: Transaction[] = [];

      for (let i = 0; i < tempRows.length; i++) {
        const row = tempRows[i];
        let predictedCategory = 'Uncategorized';

        try {
          const embedRes = await fetch('/api/embed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: row.description }),
          });
          const { embedding } = await embedRes.json();

          if (embedding && supabaseUrl) {
            // Lowered threshold to -1.0 to let the database always return the closest semantic match it has
            const { data, error } = await supabase.rpc(
              'match_transaction_category',
              {
                query_embedding: embedding,
                query_is_income: row.amount > 0,
                match_threshold: -1.0,
                match_count: 1,
              }
            );

            if (data && data.length > 0 && !error) {
              predictedCategory = data[0].assigned_category;
            }
          }
        } catch (err) {
          console.error('Vector lookup failed:', err);
        }

        newProcessedRows.push({
          ...row,
          category: predictedCategory,
          isProcessing: false,
        });
      }

      // FIXED: Merge the new uploaded file entries WITH the existing screen state instead of replacing it!
      setTransactions((prev) => {
        // Prevent duplicate lines from compounding if uploading the same file twice
        const existingKeys = new Set(
          prev.map((t) => `${t.date}-${t.description}-${t.amount}`)
        );
        const filteredNew = newProcessedRows.filter(
          (t) => !existingKeys.has(`${t.date}-${t.description}-${t.amount}`)
        );
        return [...prev, ...filteredNew];
      });

      setLoadingMsg('');
    };
    reader.readAsText(file);
  };

  const saveLedgerToDatabase = async () => {
    if (!supabaseUrl || transactions.length === 0) return;
    setSyncStatus('Saving ledger...');

    try {
      const recordsToInsert = transactions.map(
        ({ date, description, amount, category }) => {
          const parts = date.split('/');
          let isoDate = date;
          if (parts.length === 3) {
            isoDate = `${parts[2]}-${parts[0].padStart(
              2,
              '0'
            )}-${parts[1].padStart(2, '0')}`;
          }
          return {
            date: isoDate,
            description: description || 'Unknown Merchant',
            amount: Number(amount) || 0,
            category: category || 'Uncategorized',
          };
        }
      );

      const { error } = await supabase
        .from('transactions')
        .upsert(recordsToInsert, { onConflict: 'date,description,amount' });

      if (!error) {
        setSyncStatus('✓ Ledger successfully synced to cloud!');
        setTimeout(() => setSyncStatus(''), 4000);
      } else {
        setSyncStatus('Error saving rows.');
        console.error(error);
      }
    } catch (err) {
      setSyncStatus('Error executing cloud storage script.');
      console.error(err);
    }
  };

  const handleCategoryChange = async (
    id: string | number,
    newCategory: string,
    description: string,
    amount: number
  ) => {
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.id === id ? { ...tx, category: newCategory, isProcessing: true } : tx
      )
    );

    try {
      const embedRes = await fetch('/api/embed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: description }),
      });
      const { embedding } = await embedRes.json();

      if (embedding && supabaseUrl) {
        await supabase.from('intelligent_rules').insert({
          raw_description: description,
          is_income: amount > 0,
          embedding: embedding,
          assigned_category: newCategory,
        });
      }
    } catch (err) {
      console.error('Failed to register vector coordinate:', err);
    }

    setTransactions((prev) =>
      prev.map((tx) =>
        tx.id === id
          ? { ...tx, category: newCategory, isProcessing: false }
          : tx
      )
    );
  };

  const chartData: ChartItem[] = useMemo(() => {
    const summary: { [key: string]: number } = {};
    transactions.forEach((tx) => {
      if (tx.amount < 0) {
        const cat = tx.category;
        summary[cat] = (summary[cat] || 0) + Math.abs(tx.amount);
      }
    });
    return Object.keys(summary).map((key) => ({
      name: key,
      value: parseFloat(summary[key].toFixed(2)),
    }));
  }, [transactions]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans p-8">
      <header className="mb-8 border-b border-slate-200 flex justify-between items-center pb-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
            AnFinance
          </h1>
          <p className="text-sm text-slate-500">
            AI-Powered intelligent semantic expense categorization engine.
          </p>
        </div>
        {transactions.length > 0 && (
          <button
            onClick={saveLedgerToDatabase}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl transition shadow-sm text-sm"
          >
            {syncStatus || '💾 Save Ledger to Cloud'}
          </button>
        )}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h2 className="text-lg font-semibold mb-3 text-slate-900">
              Import Statements
            </h2>
            <input
              type="file"
              ref={fileInputRef}
              onChange={(e) =>
                e.target.files?.[0] && handleCSVFileParse(e.target.files[0])
              }
              accept=".csv"
              className="hidden"
            />
            {loadingMsg ? (
              <div className="border-2 border-indigo-200 rounded-xl p-8 text-center bg-indigo-50/20 animate-pulse">
                <div className="text-indigo-600 text-sm font-semibold">
                  {loadingMsg}
                </div>
              </div>
            ) : (
              <div
                className="border-2 border-dashed border-indigo-200 rounded-xl p-8 text-center bg-indigo-50/40 hover:bg-indigo-50/80 transition cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
              >
                <p className="text-sm font-semibold text-slate-700">
                  Click to upload statement sheet
                </p>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-100">
              <h2 className="text-lg font-semibold text-slate-900">
                Recent Activity
              </h2>
            </div>
            {transactions.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-sm">
                Upload statement file to begin AI classification.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 border-b border-slate-100">
                      <th className="p-4">Date</th>
                      <th className="p-4">Payee Description</th>
                      <th className="p-4">Amount</th>
                      <th className="p-4">Category Interpretation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.map((tx) => (
                      <tr
                        key={tx.id}
                        className="hover:bg-slate-50/70 transition"
                      >
                        <td className="p-4 text-slate-500">{tx.date}</td>
                        <td className="p-4 font-medium max-w-[240px] truncate">
                          {tx.description}
                        </td>
                        <td
                          className={`p-4 font-semibold ${
                            tx.amount > 0
                              ? 'text-emerald-600'
                              : 'text-slate-700'
                          }`}
                        >
                          {tx.amount > 0
                            ? `+$${tx.amount.toFixed(2)}`
                            : `-$${Math.abs(tx.amount).toFixed(2)}`}
                        </td>
                        <td className="p-4">
                          <select
                            value={tx.category}
                            disabled={tx.isProcessing}
                            onChange={(e) =>
                              handleCategoryChange(
                                tx.id,
                                e.target.value,
                                tx.description,
                                tx.amount
                              )
                            }
                            className={`px-2 py-1 rounded-md text-xs font-semibold border bg-slate-50 border-slate-200 focus:outline-none ${
                              tx.isProcessing ? 'opacity-40' : ''
                            }`}
                          >
                            {CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm sticky top-8">
            <h2 className="text-lg font-semibold mb-6 text-slate-900">
              Spending Overview
            </h2>
            {chartData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-slate-400 border border-dashed border-slate-100 rounded-xl">
                Waiting for statement values...
              </div>
            ) : (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData}
                      cx="50%"
                      cy="45%"
                      innerRadius={0}
                      outerRadius={80}
                      dataKey="value"
                      label={({ name, percent }) => {
                        const pct =
                          typeof percent === 'number'
                            ? (percent * 100).toFixed(0)
                            : '0';
                        return `${name}: ${pct}%`;
                      }}
                    >
                      {chartData.map((entry, index) => {
                        const catIndex = CATEGORIES.indexOf(entry.name);
                        return (
                          <Cell
                            key={`cell-${index}`}
                            fill={COLORS[catIndex !== -1 ? catIndex : 6]}
                          />
                        );
                      })}
                    </Pie>
                    <Tooltip formatter={(value) => `$${value}`} />
                    <Legend
                      verticalAlign="bottom"
                      height={45}
                      iconType="circle"
                      wrapperStyle={{ fontSize: '11px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
