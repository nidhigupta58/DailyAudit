/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  User, 
  signOut 
} from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  addDoc, 
  serverTimestamp, 
  orderBy, 
  Timestamp,
  doc,
  setDoc
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { format, differenceInDays, startOfDay, isSameDay } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Moon, 
  LogOut, 
  CheckCircle2, 
  Calendar, 
  TrendingUp, 
  AlertCircle,
  Plus,
  ArrowLeft,
  Sparkles
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { GoogleGenAI } from "@google/genai";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Gemini Service ---
const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// --- Types ---

interface AuditEntry {
  id: string;
  uid: string;
  date: Timestamp;
  didToday: string;
  drainedMe: string;
  doDifferently: string;
  dayNumber: number;
}

interface UserProfile {
  uid: string;
  startDate: Timestamp;
  displayName?: string;
  photoURL?: string;
}

// --- Components ---

const Button = ({ 
  children, 
  onClick, 
  variant = 'primary', 
  className,
  disabled,
  type = 'button'
}: { 
  children: React.ReactNode; 
  onClick?: () => void; 
  variant?: 'primary' | 'secondary' | 'ghost' | 'outline';
  className?: string;
  disabled?: boolean;
  type?: 'button' | 'submit';
}) => {
  const variants = {
    primary: 'bg-white text-black hover:bg-gray-200',
    secondary: 'bg-zinc-800 text-white hover:bg-zinc-700',
    ghost: 'bg-transparent text-zinc-400 hover:text-white hover:bg-zinc-800',
    outline: 'bg-transparent border border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-white'
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'px-4 py-2 rounded-lg font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2',
        variants[variant],
        className
      )}
    >
      {children}
    </button>
  );
};

const Card = ({ children, className, ...props }: { children: React.ReactNode; className?: string; [key: string]: any }) => (
  <div className={cn('bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 backdrop-blur-sm', className)} {...props}>
    {children}
  </div>
);

const AnalysisModal = ({ audits, onClose }: { audits: AuditEntry[]; onClose: () => void }) => {
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const analyze = async () => {
      try {
        const response = await genAI.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: `Analyze these daily audit entries from a 30-day challenge. 
          Identify recurring themes, energy drains, and areas of growth. 
          Be concise, insightful, and encouraging. 
          Format as markdown.
          
          Entries:
          ${audits.map(a => `Day ${a.dayNumber}:
          - Did: ${a.didToday}
          - Drained: ${a.drainedMe}
          - Change: ${a.doDifferently}`).join('\n\n')}`,
        });
        setAnalysis(response.text);
      } catch (err) {
        console.error('Analysis failed:', err);
        setAnalysis("Failed to analyze patterns. Please try again later.");
      } finally {
        setLoading(false);
      }
    };
    analyze();
  }, [audits]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/80 backdrop-blur-md">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-zinc-900 border border-zinc-800 rounded-3xl max-w-2xl w-full max-h-[80vh] overflow-hidden flex flex-col shadow-2xl"
      >
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="text-2xl font-serif italic flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-zinc-400" />
            Pattern Analysis
          </h2>
          <button onClick={onClose} className="text-zinc-500 hover:text-white">
            <Plus className="w-6 h-6 rotate-45" />
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto p-8 space-y-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <motion.div 
                animate={{ rotate: 360 }}
                transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                className="w-8 h-8 border-2 border-zinc-700 border-t-white rounded-full"
              />
              <p className="text-zinc-500 font-mono text-xs tracking-widest">Analyzing your journey...</p>
            </div>
          ) : (
            <div className="prose prose-invert prose-zinc max-w-none">
              <div className="whitespace-pre-wrap text-zinc-300 leading-relaxed font-serif text-lg">
                {analysis}
              </div>
            </div>
          )}
        </div>
        
        <div className="p-6 bg-zinc-950/50 border-t border-zinc-800">
          <Button onClick={onClose} className="w-full">Close Analysis</Button>
        </div>
      </motion.div>
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [audits, setAudits] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(false);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
      if (!u) {
        setLoading(false);
        setProfile(null);
        setAudits([]);
      }
    });
    return () => unsubscribe();
  }, []);

  // Profile & Audits Listener
  useEffect(() => {
    if (!user || !isAuthReady) return;

    setLoading(true);

    // Fetch/Create Profile
    const profileRef = doc(db, 'users', user.uid);
    const unsubProfile = onSnapshot(profileRef, async (snap) => {
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      } else {
        const newProfile: UserProfile = {
          uid: user.uid,
          startDate: Timestamp.now(),
          displayName: user.displayName || undefined,
          photoURL: user.photoURL || undefined
        };
        await setDoc(profileRef, newProfile);
        setProfile(newProfile);
      }
    });

    // Fetch Audits
    const auditsQuery = query(
      collection(db, 'audits'),
      where('uid', '==', user.uid),
      orderBy('date', 'desc')
    );

    const unsubAudits = onSnapshot(auditsQuery, (snap) => {
      const data = snap.docs.map(doc => ({ id: doc.id, ...doc.data() })) as AuditEntry[];
      setAudits(data);
      setLoading(false);
    });

    return () => {
      unsubProfile();
      unsubAudits();
    };
  }, [user, isAuthReady]);

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error('Login failed:', error);
    }
  };

  const handleLogout = () => signOut(auth);

  const todayAudit = useMemo(() => {
    return audits.find(a => isSameDay(a.date.toDate(), new Date()));
  }, [audits]);

  const dayNumber = useMemo(() => {
    if (!profile) return 1;
    const start = startOfDay(profile.startDate.toDate());
    const diff = differenceInDays(startOfDay(new Date()), start) + 1;
    return Math.min(Math.max(diff, 1), 30);
  }, [profile]);

  if (!isAuthReady || (user && loading)) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <motion.div 
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="text-zinc-500 font-mono text-sm tracking-widest uppercase"
        >
          Initializing Audit...
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-black text-white selection:bg-white selection:text-black flex flex-col items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full text-center space-y-8"
        >
          <div className="space-y-4">
            <h1 className="text-6xl font-light tracking-tighter italic font-serif">Audit</h1>
            <p className="text-zinc-500 text-lg leading-relaxed">
              Every night before bed, write 3 things: what you did today, what drained you, and what you will do differently tomorrow.
            </p>
          </div>
          
          <div className="bg-zinc-900/50 border border-zinc-800 p-8 rounded-3xl space-y-6">
            <p className="text-zinc-400 text-sm italic">
              "Not a diary. A daily audit of your own life. Do this for 30 days and you will spot patterns in yourself that took others decades to figure out."
            </p>
            <Button onClick={handleLogin} className="w-full py-4 rounded-2xl">
              Start Your 30-Day Audit
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-zinc-100 font-sans selection:bg-white selection:text-black">
      {/* Header */}
      <header className="max-w-4xl mx-auto p-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center border border-zinc-700">
            <Moon className="w-5 h-5 text-zinc-400" />
          </div>
          <div>
            <h1 className="text-xl font-serif italic tracking-tight">Audit</h1>
            <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-mono">Day {dayNumber} of 30</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <button 
            onClick={handleLogout}
            className="p-2 text-zinc-500 hover:text-white transition-colors"
            title="Sign Out"
          >
            <LogOut className="w-5 h-5" />
          </button>
          {user.photoURL && (
            <img 
              src={user.photoURL} 
              alt={user.displayName || 'User'} 
              className="w-8 h-8 rounded-full border border-zinc-800"
              referrerPolicy="no-referrer"
            />
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-6 space-y-12 pb-24">
        <AnimatePresence mode="wait">
          {showForm ? (
            <motion.div
              key="form"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <AuditForm 
                dayNumber={dayNumber} 
                onClose={() => setShowForm(false)} 
                uid={user.uid}
              />
            </motion.div>
          ) : (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-12"
            >
              {/* Hero / Today's Status */}
              <section>
                {todayAudit ? (
                  <Card className="bg-zinc-900/30 border-zinc-800/50 flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="space-y-2 text-center md:text-left">
                      <h2 className="text-2xl font-serif italic">Today's audit is complete.</h2>
                      <p className="text-zinc-500">Rest well. You've taken another step toward clarity.</p>
                    </div>
                    <div className="flex items-center gap-2 text-emerald-500 bg-emerald-500/10 px-4 py-2 rounded-full border border-emerald-500/20">
                      <CheckCircle2 className="w-5 h-5" />
                      <span className="text-sm font-medium">Day {todayAudit.dayNumber} Logged</span>
                    </div>
                  </Card>
                ) : (
                  <div className="text-center space-y-6 py-12">
                    <div className="space-y-2">
                      <h2 className="text-4xl font-serif italic tracking-tight">Ready for your nightly audit?</h2>
                      <p className="text-zinc-500 max-w-md mx-auto">
                        Take five minutes to reflect on your day. Spot the patterns, change the future.
                      </p>
                    </div>
                    <Button onClick={() => setShowForm(true)} className="px-8 py-4 rounded-2xl text-lg">
                      Log Day {dayNumber}
                    </Button>
                  </div>
                )}
              </section>

              {/* Analysis Trigger */}
              {audits.length >= 3 && (
                <section>
                  <Card className="bg-gradient-to-br from-zinc-900 to-black border-zinc-800 flex flex-col md:flex-row items-center justify-between gap-6 p-8">
                    <div className="space-y-2 text-center md:text-left">
                      <h3 className="text-xl font-serif italic">Spot the patterns.</h3>
                      <p className="text-zinc-500 text-sm">You have enough data for a preliminary analysis of your life patterns.</p>
                    </div>
                    <Button onClick={() => setShowAnalysis(true)} variant="outline" className="rounded-xl px-6">
                      Analyze Journey
                    </Button>
                  </Card>
                </section>
              )}

              {showAnalysis && <AnalysisModal audits={audits} onClose={() => setShowAnalysis(false)} />}

              {/* Progress Grid */}
              <section className="space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs uppercase tracking-[0.2em] text-zinc-500 font-mono flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    30-Day Journey
                  </h3>
                  <span className="text-xs text-zinc-600 font-mono">
                    {audits.length}/30 Days
                  </span>
                </div>
                <div className="grid grid-cols-6 sm:grid-cols-10 gap-3">
                  {Array.from({ length: 30 }).map((_, i) => {
                    const day = i + 1;
                    const audit = audits.find(a => a.dayNumber === day);
                    const isToday = day === dayNumber;
                    
                    return (
                      <div 
                        key={day}
                        className={cn(
                          "aspect-square rounded-xl border flex items-center justify-center text-[10px] font-mono transition-all duration-300",
                          audit 
                            ? "bg-white text-black border-white shadow-[0_0_15px_rgba(255,255,255,0.1)]" 
                            : isToday 
                              ? "border-zinc-400 text-zinc-400 animate-pulse" 
                              : "border-zinc-800 text-zinc-700"
                        )}
                      >
                        {day}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Recent Entries */}
              {audits.length > 0 && (
                <section className="space-y-6">
                  <h3 className="text-xs uppercase tracking-[0.2em] text-zinc-500 font-mono flex items-center gap-2">
                    <TrendingUp className="w-4 h-4" />
                    Recent Reflections
                  </h3>
                  <div className="space-y-4">
                    {audits.slice(0, 3).map((audit) => (
                      <Card key={audit.id} className="hover:border-zinc-700 transition-colors group">
                        <div className="flex items-start justify-between mb-4">
                          <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
                            Day {audit.dayNumber} • {format(audit.date.toDate(), 'MMM d, yyyy')}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                          <div className="space-y-1">
                            <p className="text-[10px] uppercase text-zinc-600 font-mono tracking-tighter">Did Today</p>
                            <p className="text-sm text-zinc-300 line-clamp-2">{audit.didToday}</p>
                          </div>
                          <div className="space-y-1">
                            <p className="text-[10px] uppercase text-zinc-600 font-mono tracking-tighter">Drained Me</p>
                            <p className="text-sm text-zinc-300 line-clamp-2">{audit.drainedMe}</p>
                          </div>
                          <div className="space-y-1">
                            <p className="text-[10px] uppercase text-zinc-600 font-mono tracking-tighter">Tomorrow's Change</p>
                            <p className="text-sm text-zinc-300 line-clamp-2">{audit.doDifferently}</p>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                </section>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer Quote */}
      {!showForm && (
        <footer className="max-w-4xl mx-auto p-12 text-center">
          <p className="text-zinc-700 text-sm font-serif italic">
            "The unexamined life is not worth living." — Socrates
          </p>
        </footer>
      )}
    </div>
  );
}

// --- Form Component ---

function AuditForm({ dayNumber, onClose, uid }: { dayNumber: number; onClose: () => void; uid: string }) {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    didToday: '',
    drainedMe: '',
    doDifferently: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const steps = [
    {
      id: 1,
      label: "What did you do today?",
      description: "List your main activities and accomplishments.",
      field: "didToday" as const,
      placeholder: "I completed the project proposal, went for a 30-minute run..."
    },
    {
      id: 2,
      label: "What drained you today?",
      description: "Identify the moments or tasks that took your energy.",
      field: "drainedMe" as const,
      placeholder: "Endless back-to-back meetings, scrolling social media for too long..."
    },
    {
      id: 3,
      label: "What will you do differently tomorrow?",
      description: "One actionable change to improve your next 24 hours.",
      field: "doDifferently" as const,
      placeholder: "I will block out 2 hours for deep work in the morning..."
    }
  ];

  const currentStep = steps[step - 1];

  const handleNext = () => {
    if (step < 3) setStep(step + 1);
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
    else onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      handleNext();
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await addDoc(collection(db, 'audits'), {
        uid,
        date: serverTimestamp(),
        ...formData,
        dayNumber
      });
      onClose();
    } catch (err) {
      console.error('Failed to save audit:', err);
      setError('Something went wrong. Please try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <button 
          onClick={handleBack}
          className="flex items-center gap-2 text-zinc-500 hover:text-white transition-colors text-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          {step === 1 ? 'Cancel' : 'Back'}
        </button>
        <div className="flex gap-1">
          {steps.map((s) => (
            <div 
              key={s.id} 
              className={cn(
                "h-1 w-8 rounded-full transition-all duration-500",
                s.id <= step ? "bg-white" : "bg-zinc-800"
              )} 
            />
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        <div className="space-y-4">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-2"
          >
            <h2 className="text-3xl font-serif italic tracking-tight">{currentStep.label}</h2>
            <p className="text-zinc-500 text-sm">{currentStep.description}</p>
          </motion.div>

          <textarea
            autoFocus
            required
            value={formData[currentStep.field]}
            onChange={(e) => setFormData({ ...formData, [currentStep.field]: e.target.value })}
            placeholder={currentStep.placeholder}
            className="w-full h-48 bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 text-lg text-zinc-200 placeholder:text-zinc-700 focus:outline-none focus:border-zinc-600 transition-colors resize-none"
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 text-red-500 text-sm bg-red-500/10 p-4 rounded-xl border border-red-500/20">
            <AlertCircle className="w-4 h-4" />
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <Button 
            type="submit" 
            disabled={!formData[currentStep.field] || isSubmitting}
            className="px-12 py-4 rounded-2xl"
          >
            {isSubmitting ? 'Saving...' : step === 3 ? 'Complete Audit' : 'Next Step'}
          </Button>
        </div>
      </form>
    </div>
  );
}
