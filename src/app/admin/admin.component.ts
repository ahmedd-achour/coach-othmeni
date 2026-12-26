import { from as rxFrom } from 'rxjs';
import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Firestore, collection, collectionData, query, doc, updateDoc, where, orderBy, limit, getDocs, Timestamp, getCountFromServer } from '@angular/fire/firestore';
import { Observable, Subscription } from 'rxjs';
import { Chart, registerables } from 'chart.js';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { getAuth, onAuthStateChanged } from 'firebase/auth';

Chart.register(...registerables);

interface ApplicationRecord {
  id: string;
  client_profile: {
    name: string;
    email: string;
    phone: string;
    country: string;
  };
  physical_metrics: {
    height_cm: number;
    current_weight_kg: number;
    target_weight_kg: number;
  };
  coaching_questionnaire?: {

  personal?: {

    age?: number;

    gender?: string;

    timezone?: string;

  };

  goals?: {

    desired_weight_loss?: string;

    target_date?: string;

    previous_attempts?: string;

    worked_before?: string;

    didnt_work?: string;

    yoyo_dieting?: string;

  };

  training?: {

    experience?: string;

    equipment?: string;

    training_days?: string;

    preferred_time?: string;

    injuries?: string;

    activity_level?: string;

  };

  nutrition?: {

    diet?: string;

    allergies?: string;

    disliked_foods?: string;

    cooking?: string;

    food_budget?: string;

    eating_pattern?: string;

    alcohol?: string;

  };

  lifestyle?: {

    occupation?: string;

    sleep_hours?: string;

    stress_level?: string;

    water_intake?: string;

  };

  mindset?: {

    biggest_obstacle?: string;

    cravings_management?: string;

    checkin_frequency?: string;

  };

  medical?: {

    medical_conditions?: string;

    medications?: string;

  };

};
  subscription: {
    plan_name: string;
    amount: number;
    stripePriceId?: string;
    stripePdfPriceId?: string;
  };
  payment?: {
    stripeSessionId?: string | null;
    status: 'pending' | 'paid' | 'cancelled';
  };


}

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin.component.html',
  styleUrls: ['./admin.component.css']
})
export class AdminComponent implements OnInit, OnDestroy {

  credentials = { email: '', password: '' };
  isAuthenticated = false;
  loginErrorMessage = '';
  isLoginMode = true;

  applications: ApplicationRecord[] = [];
  filteredApplications: ApplicationRecord[] = [];
  private dataSubscription!: Subscription;

  // Real-Time Workspace Filters
  searchTerm = '';
  selectedCountry = '';
  selectedStatus = 'all';

  // Telemetry Metric Trackers
  totalLeadsCount = 0;
  paidConversionsCount = 0;
  conversionRatePercent = 0;
  grossRevenueUsd = 0;
  avgWeightLossKg = 0;
  lossGoalPercent = 0;
  gainMusclePercent = 0;

  countryStats: any[] = [];
  tierStats: any[] = [];

  private paymentChart!: Chart;
  private tierRevenueChart!: Chart;

    // ===== Website visitors =====
  vz: any = null;
  vzError = '';
  private vzLoading = false;

  private startVisitors() {
    try {
      this.loadVisitors();
    } catch (e) {
      console.error('Visitors auth error', e);
    }
  }

  refreshVisitors() { this.loadVisitors(); }

  private async loadVisitors() {
    if (this.vzLoading) return;
    this.vzLoading = true;
    try {
      const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
      const d7 = new Date(startToday); d7.setDate(d7.getDate() - 6);
      const d30 = new Date(startToday); d30.setDate(d30.getDate() - 29);

      const snap = await getDocs(query(
        collection(this.firestore, 'visits'),
        where('ts', '>=', Timestamp.fromDate(d30)),
        orderBy('ts', 'desc'),
        limit(10000)
      ));
      const rows: { t: Date; vid: string; src: string }[] = [];
      snap.forEach((d) => {
        const x: any = d.data();
        const t = x.ts && x.ts.toDate ? x.ts.toDate() : null;
        if (t) rows.push({ t, vid: String(x.vid || ''), src: String(x.src || 'direct') });
      });

      const agg = (from: Date) => {
        const set = new Set<string>();
        let visits = 0;
        for (const r of rows) { if (r.t >= from) { visits++; set.add(r.vid); } }
        return { visitors: set.size, visits };
      };

      const bySrc: { [k: string]: { v: Set<string>; n: number } } = {};
      for (const r of rows) {
        if (!bySrc[r.src]) bySrc[r.src] = { v: new Set<string>(), n: 0 };
        bySrc[r.src].v.add(r.vid);
        bySrc[r.src].n++;
      }
      const srcList = Object.keys(bySrc)
        .map((k) => ({ name: k, visitors: bySrc[k].v.size, visits: bySrc[k].n, pct: 0 }))
        .sort((a, b) => b.visits - a.visits)
        .slice(0, 8);
      const maxS = srcList.length ? srcList[0].visits : 1;
      srcList.forEach((s) => { s.pct = Math.max(4, Math.round((s.visits * 100) / maxS)); });

      const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const days: { label: string; n: number; pct: number }[] = [];
      for (let i = 0; i < 7; i++) {
        const a = new Date(d7); a.setDate(d7.getDate() + i);
        const b = new Date(a); b.setDate(a.getDate() + 1);
        let n = 0;
        for (const r of rows) { if (r.t >= a && r.t < b) n++; }
        days.push({ label: names[a.getDay()], n, pct: 0 });
      }
      const maxD = Math.max(1, ...days.map((d) => d.n));
      days.forEach((d) => { d.pct = d.n ? Math.max(6, Math.round((d.n * 100) / maxD)) : 2; });

      const cnt = await getCountFromServer(collection(this.firestore, 'visits'));

      this.vz = {
        today: agg(startToday),
        last7: agg(d7),
        last30: agg(d30),
        total: cnt.data().count,
        sources: srcList,
        days
      };
      this.vzError = '';
    } catch (e: any) {
      console.error('Visitors load error', e);
      this.vzError = 'Could not load visitors: ' + (e && (e.code || e.message) ? (e.code || e.message) : 'unknown error');
    } finally {
      this.vzLoading = false;
      this.cdr.detectChanges();
    }
  }

  constructor(private firestore: Firestore, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.startVisitors();
    if (sessionStorage.getItem('admin_pw')) {
      this.isAuthenticated = true;
      setTimeout(() => this.loadData(), 100);
    }
  }
isCancelingMap: { [key: string]: boolean } = {};

async cancelSubscription(applicationId: string) {
    if (!applicationId) return;

    const confirmCancel = confirm("Are you sure you want to disable credit card auto-renewal for this client?");
    if (!confirmCancel) return;

    this.isCancelingMap[applicationId] = true;

    try {
      const functions = getFunctions();
      const cancelFn = httpsCallable<{ applicationId: string }, { success: boolean; message: string }>(
        functions,
        'cancelUserSubscription'
      );

      const response = await cancelFn({ applicationId });

      if (response.data?.success) {
        alert("Success! Auto-renewal stopped. Stripe is updating the database ledger files now.");
      }
    } catch (error: any) {
      console.error("Cancellation trip failure:", error);
      alert(`Operation Failed: ${error.message || error}`);
    } finally {
      this.isCancelingMap[applicationId] = false;
      this.cdr.detectChanges();
    }
  }
  toggleAuthMode() {
    this.isLoginMode = !this.isLoginMode;
    this.loginErrorMessage = '';
  }

  async handleAuthSubmit() {
    if (!this.isLoginMode) {
      this.loginErrorMessage = 'Registration closed. Please login with the master credentials.';
      this.isLoginMode = true;
      return;
    }
    sessionStorage.setItem('admin_pw', this.credentials.password);
    try {
      await this.fetchApplications();
      this.isAuthenticated = true;
      this.loginErrorMessage = '';
      setTimeout(() => this.loadData(), 100);
    } catch (e) {
      sessionStorage.removeItem('admin_pw');
      this.loginErrorMessage = 'Access Refused. Invalid credentials.';
    }
    this.cdr.detectChanges();
  }

  private async fetchApplications(): Promise<any[]> {
    const call = httpsCallable<{ password: string }, { applications: any[] }>(getFunctions(), 'getApplications');
    const res = await call({ password: sessionStorage.getItem('admin_pw') || '' });
    return res.data.applications;
  }

  private loadData() {
    const ref = collection(this.firestore, 'coaching_applications');
    const q = query(ref);

    this.dataSubscription = (rxFrom(this.fetchApplications()) as Observable<any[]>)
      .subscribe({
        next: (rawDocs) => {
          if (!rawDocs || rawDocs.length === 0) {
            this.applications = [];
            this.applyFilters();
            return;
          }

       this.applications = rawDocs.map(docData => {
  return {
    id: docData.id,
    client_profile: {
      name: docData.client_profile?.name || 'Anonymous',
      email: docData.client_profile?.email || '',
      phone: docData.client_profile?.phone || '',
      country: docData.client_profile?.country || 'Unknown'
    },
    physical_metrics: {
      height_cm: Number(docData.physical_metrics?.height_cm || 0),
      current_weight_kg: Number(docData.physical_metrics?.current_weight_kg || 0),
      target_weight_kg: Number(docData.physical_metrics?.target_weight_kg || 0)
    },
    // FIX: Spread the raw questionnaire data directly so new questions aren't dropped!
    coaching_questionnaire: docData.coaching_questionnaire ? {
      personal: { ...docData.coaching_questionnaire.personal },
      goals: { ...docData.coaching_questionnaire.goals },
      training: { ...docData.coaching_questionnaire.training },
      nutrition: { ...docData.coaching_questionnaire.nutrition },
      lifestyle: { ...docData.coaching_questionnaire.lifestyle },
      mindset: { ...docData.coaching_questionnaire.mindset },
      medical: { ...docData.coaching_questionnaire.medical }
    } : {},
    subscription: {
      plan_name: docData.subscription?.plan_name || docData.subscription_tier?.plan_name || 'Standard Plan',
      amount: Number(docData.subscription?.amount || docData.subscription_tier?.amount_paid_usd || 0),
      stripePriceId: docData.subscription?.stripePriceId || '',
      stripePdfPriceId: docData.subscription?.stripePdfPriceId || ''
    },
    payment: {
      stripeSessionId: docData.payment?.stripeSessionId || null,
      status: docData.payment?.status === 'paid' ? 'paid' : docData.payment?.status === 'cancelled' ? 'cancelled' : 'pending',
    }
  };
});

          // Client-side sort fallback


          this.applyFilters();
        },
        error: (err) => {
          console.error('CRITICAL: Firestore sub pipeline crashed:', err);
        }
      });
  }

  applyFilters() {
    this.runDeepAnalysis();

    this.filteredApplications = this.applications.filter(app => {
      const searchMatch = !this.searchTerm ||
        app.client_profile?.name?.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        app.client_profile?.email?.toLowerCase().includes(this.searchTerm.toLowerCase());

      const countryMatch = !this.selectedCountry || app.client_profile?.country === this.selectedCountry;
      const statusMatch = this.selectedStatus === 'all' ||
        app.payment?.status === this.selectedStatus;

      return searchMatch && countryMatch && statusMatch;
    });

    this.cdr.detectChanges();

    setTimeout(() => {
      this.renderCharts();
    }, 50);
  }

  private runDeepAnalysis() {
    if (!this.applications || this.applications.length === 0) {
      this.totalLeadsCount = 0;
      this.paidConversionsCount = 0;
      this.grossRevenueUsd = 0;
      this.conversionRatePercent = 0;
      return;
    }

    let paidCount = 0;
    let accumulatedRevenue = 0;
    let weightLossSum = 0;
    let weightLossCount = 0;

    const countryMap = new Map<string, number>();
    const tierMap = new Map<string, number>();

    this.applications.forEach(app => {
      const isPaid = app.payment?.status === 'paid';
      const amount = Number(app.subscription?.amount || 0);

      const currentWeight = Number(app.physical_metrics?.current_weight_kg || 0);
      const targetWeight = Number(app.physical_metrics?.target_weight_kg || 0);
      const loss = currentWeight - targetWeight;

      // ADJUSTMENT: Total revenues is sum of amount where payment status == "paid"
      // ADJUSTMENT: Paid conversion is the sum of documents where status == "paid"
      if (isPaid) {
        paidCount++;
        accumulatedRevenue += amount;
      }

      if (loss > 0) {
        weightLossSum += loss;
        weightLossCount++;
      }

      const country = app.client_profile?.country || 'Unknown';
      const tier = app.subscription?.plan_name || 'Unknown';

      countryMap.set(country, (countryMap.get(country) || 0) + 1);
      tierMap.set(tier, (tierMap.get(tier) || 0) + 1);
    });

    this.totalLeadsCount = this.applications.length;
    this.paidConversionsCount = paidCount;
    this.grossRevenueUsd = Math.round(accumulatedRevenue);

    // ADJUSTMENT: Conversion rate is exactly (total paid over total users) * 100
    this.conversionRatePercent = this.totalLeadsCount ? Math.round((paidCount / this.totalLeadsCount) * 100) : 0;

    this.avgWeightLossKg = weightLossCount ? Math.round((weightLossSum / weightLossCount) * 10) / 10 : 0;
    this.lossGoalPercent = this.totalLeadsCount ? Math.round((weightLossCount / this.totalLeadsCount) * 100) : 0;
    this.gainMusclePercent = 100 - this.lossGoalPercent;

    this.countryStats = Array.from(countryMap, ([country, count]) => ({ country, count }));
    this.tierStats = Array.from(tierMap, ([tier, count]) => ({ tier, count }));
  }

  private renderCharts() {
    this.destroyCharts();

    const paymentCanvas = document.getElementById('paymentChart') as HTMLCanvasElement;
    const tierCanvas = document.getElementById('tierRevenueChart') as HTMLCanvasElement;

    if (!paymentCanvas || !tierCanvas) return;

    try {
      this.paymentChart = new Chart(paymentCanvas, {
        type: 'doughnut',
        data: {
          labels: ['Paid', 'Pending'],
          datasets: [{
            data: [this.paidConversionsCount, this.totalLeadsCount - this.paidConversionsCount],
            backgroundColor: ['#5B7065', '#C5A059'],
            borderWidth: 1
          }]
        },
        options: { responsive: true, maintainAspectRatio: false }
      });

      this.tierRevenueChart = new Chart(tierCanvas, {
        type: 'bar',
        data: {
          labels: this.tierStats.map(t => t.tier),
          datasets: [{
            label: 'Registrations By Plan',
            data: this.tierStats.map(t => t.count),
            backgroundColor: '#5B7065'
          }]
        },
        options: { responsive: true, indexAxis: 'y' }
      });
    } catch (e) {
      console.error('ChartJs integration loop issue:', e);
    }
  }

  private destroyCharts() {
    if (this.paymentChart) this.paymentChart.destroy();
    if (this.tierRevenueChart) this.tierRevenueChart.destroy();
  }

  async togglePaymentStatus(app: ApplicationRecord) {
    if (!app.id) return;

    const currentStatus = app.payment?.status || 'pending';
    const newStatus = currentStatus === 'paid' ? 'pending' : 'paid';

    try {
      await updateDoc(doc(this.firestore, `coaching_applications/${app.id}`), {
        'payment.status': newStatus
      });
    } catch (e) {
      console.error('Failed to patch status field parameter:', e);
    }
  }

  handleAdminLogout() {
    sessionStorage.removeItem('admin_pw');
    this.destroyCharts();
    if (this.dataSubscription) this.dataSubscription.unsubscribe();
    this.isAuthenticated = false;
    sessionStorage.removeItem('admin_session_token');
  }
// ==========================================
// 1. ADD THESE PROPERTIES TO YOUR CLASS
// ==========================================
// UX Detail Modal Controller Elements
selectedApp: ApplicationRecord | null = null; // Tracks the application currently open in the modal

// Renamed to match the template's [(ngModel)] binding
statusFilter = 'all';

// ==========================================
// 2. ADD THESE METHODS INTO YOUR CLASS
// ==========================================

/**
 * Opens the full master-detail sheet view modal for a specific application
 * @param app The fully destructured client record object mapping
 */
openDetails(app: ApplicationRecord): void {
  this.selectedApp = app;
  // Lock background layout scrolling while analyzing details
  document.body.style.overflow = 'hidden';
}

/**
 * Closes the master-detail modal view panel overlay cleanly
 */
closeDetails(): void {
  this.selectedApp = null;
  // Restore primary workspace screen layout scroll behaviors
  document.body.style.overflow = '';
}
  ngOnDestroy() {
    this.destroyCharts();
    if (this.dataSubscription) this.dataSubscription.unsubscribe();
  }
}
