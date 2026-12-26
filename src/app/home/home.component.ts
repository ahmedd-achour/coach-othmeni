import { Component, OnInit, AfterViewInit } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { Firestore, collection, addDoc, serverTimestamp } from '@angular/fire/firestore';
import Swal from 'sweetalert2'

interface Metric {
  value: string;
  label: string;
}

interface MethodStep {
  number: string;
  title: string;
  description: string;
}

interface PricingTier {
  name: string;
  price: number;
  features: string[];
  isPopular?: boolean;
  ctaText: string;
  productKey: string;       // basic | advanced | vip | test (price is set on the server)
}

interface NutritionLeaf {
  name: string;
}

export interface FormData {

  // Existing
  name: string;
  email: string;
  phone: string;
  instagram: string;

  height: number | null;
  weight: number | null;
  targetWeight: number | null;

  country: string;

  // ------------------------
  // PERSONAL
  // ------------------------

  age: number | null;
  gender: string;

  // ------------------------
  // GOALS
  // ------------------------

  weightGoal: string;
  targetDate: string;

  previousAttempts: string;
  workedBefore: string;
  didntWorkBefore: string;
  yoyoDieting: string;

  // ------------------------
  // TRAINING
  // ------------------------

  experience: string;
  equipment: string;
  trainingDays: string;
  preferredTrainingTime: string;

  injuries: string;
  activityLevel: string;

  // ------------------------
  // NUTRITION
  // ------------------------

  dietPreference: string;

  allergies: string;

  dislikedFoods: string;

  cookingHabits: string;

  foodBudget: string;

  eatingPattern: string;

  alcoholConsumption: string;

  // ------------------------
  // LIFESTYLE
  // ------------------------

  occupation: string;

  sleepHours: string;

  stressLevel: string;

  waterIntake: string;

  // ------------------------
  // MINDSET
  // ------------------------

  biggestObstacle: string;

  cravingsManagement: string;

  checkInFrequency: string;

  // ------------------------
  // MEDICAL
  // ------------------------

  medicalConditions: string;

  medications: string;

}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css']
})
export class HomeComponent implements OnInit, AfterViewInit {
    private readonly CONTACT_EMAIL = 'carthageathletica@gmail.com';

  metrics: Metric[] = [
    { value: '15+', label: 'Years Experience' },
    { value: '1000+', label: 'Transformations' },
    { value: '99.7%', label: 'Custom Blueprint' },
    { value: '57,000+', label: 'Instagram Community' },
  ];

  methodSteps: MethodStep[] = [
    {
      number: '01',
      title: 'Deep Intake Audit',
      description: 'We analyze your starting point: your metabolic baseline, body stats, and current lifestyle roadblocks.'
    },
    {
      number: '02',
      title: 'Tailored Blueprint',
      description: 'We construct a fully personalized training and nutrition plan aligned with your specific food preferences and restrictions.'
    },
    {
      number: '03',
      title: 'Weekly Tuning Checkins',
      description: 'Direct review and weekly feedback loops to adapt details dynamically as your body changes.'
    },
    {
      number: '04',
      title: 'Monthly Video Calls',
      description: 'Regular one-on-one video calls with your coach to discuss progress and adjust your plan as needed.'
    }
  ];

  nutritionLeaves: NutritionLeaf[] = [
    { name: 'Keto / Low Carb Option' },
    { name: 'Halal Compliance' },
    { name: 'Diabetic / PCOS Support' },
    { name: 'Allergy-Safe Filters' },
    { name: 'Premium Macro Audits' }
  ];

  pricingTiers: PricingTier[] = [
    {
      name: 'Basic Pack',
      price: 50,
      features: [
        'custom training program built around your goals',
        'weekly check-ins to track your progress',
        'progress photo review by your coach',
        'full plan review every month',
        'email support whenever you need it',
      ],
      isPopular: false,
      ctaText: 'Get The Basic Pack',
      productKey: 'basic'
    },
    {
      name: 'Advanced Pack',
      price: 100,
      features: [
        'custom training program built around your goals',
        'personalized nutrition plan for how you actually eat',
        'your plan adjusted every two weeks',
        'swappable meals and a ready-to-use grocery list',
        'weekly check-ins to track your progress',
        'progress photo review by your coach',
        'direct messaging support with your coach',
      ],
      isPopular: true,
      ctaText: 'Get The Advanced Pack',
      productKey: 'advanced'
    },
    {
      name: 'VIP Pack',
      price: 150,
      features: [
        'custom training program built around your goals',
        'personalized nutrition plan for how you actually eat',
        'your plan adjusted every two weeks',
        'swappable meals and a ready-to-use grocery list',
        'weekly check-ins to track your progress',
        'progress photo review by your coach',
        'priority whatsapp access to your coach',
        'a monthly video call with your coach'
      ],
      isPopular: false,
      ctaText: 'Get The VIP Pack',
      productKey: 'vip'
    }
  ];

  // $1 test product — only shown when the page is opened with ?stripetest=1
  private readonly testTier: PricingTier = {
    name: 'Test Pack (internal)',
    price: 1,
    features: ['internal test of the real Stripe payment flow ($1)'],
    isPopular: false,
    ctaText: 'Run $1 Test',
    productKey: 'test'
  };

  ebook = { name: 'Elite Performance Nutrition & Training Guide', price: 15 };
  isProcessingEbook = false;

  isPopupVisible = false;
  currentStep = 1;
  selectedPlan: PricingTier | null = null;
  stripeErrorMessage = '';
  isProcessingPayment = false;
  checkoutOpened = false;

formData: FormData = {

  // Existing
  name: '',
  email: '',
  phone: '',
  instagram: '',

  height: null,
  weight: null,
  targetWeight: null,

  country: '',

  // PERSONAL

  age: null,
  gender: '',

  // GOALS

  weightGoal: '',
  targetDate: '',

  previousAttempts: '',
  workedBefore: '',
  didntWorkBefore: '',
  yoyoDieting: '',

  // TRAINING

  experience: '',
  equipment: '',
  trainingDays: '',
  preferredTrainingTime: '',

  injuries: '',
  activityLevel: '',

  // NUTRITION

  dietPreference: '',
  allergies: '',
  dislikedFoods: '',
  cookingHabits: '',
  foodBudget: '',
  eatingPattern: '',
  alcoholConsumption: '',

  // LIFESTYLE

  occupation: '',
  sleepHours: '',
  stressLevel: '',
  waterIntake: '',

  // MINDSET

  biggestObstacle: '',
  cravingsManagement: '',
  checkInFrequency: '',

  // MEDICAL

  medicalConditions: '',
  medications: ''

};

openApp(): void {
  window.location.href = 'https://www.dewslife.com.tr';
}
  async handlePaymentSubmit(): Promise<void> {
    if (this.isProcessingPayment || !this.selectedPlan) return;

    if (!this.formData.country?.trim()) {
      this.stripeErrorMessage = 'Please select your country of residence.';
      return;
    }

    this.isProcessingPayment = true;
    this.stripeErrorMessage = '';


    try { 
      const createCheckoutSessionFn = httpsCallable<any, { checkoutUrl: string; applicationId: string }>(
        this.functions,
        'createCheckoutSession'
      );

    const payload = {

  client_profile: {

    name: this.formData.name.trim(),

    email: this.formData.email.trim().toLowerCase(),

    phone: this.formData.phone.trim(),

    instagram: (this.formData.instagram || '').trim().slice(0, 100),

    country: this.formData.country.trim()

  },

  physical_metrics: {

    height_cm: Number(this.formData.height),

    current_weight_kg: Number(this.formData.weight),

    target_weight_kg: Number(this.formData.targetWeight)

  },

  coaching_questionnaire: {

    personal: {

      age: this.formData.age,

      gender: this.formData.gender,


    },

    goals: {

      desired_weight_loss: this.formData.weightGoal,

      target_date: this.formData.targetDate,

      previous_attempts: this.formData.previousAttempts,

      worked_before: this.formData.workedBefore,

      didnt_work: this.formData.didntWorkBefore,

      yoyo_dieting: this.formData.yoyoDieting

    },

    training: {

      experience: this.formData.experience,

      equipment: this.formData.equipment,

      training_days: this.formData.trainingDays,

      preferred_time: this.formData.preferredTrainingTime,

      injuries: this.formData.injuries,

      activity_level: this.formData.activityLevel

    },

    nutrition: {

      diet: this.formData.dietPreference,

      allergies: this.formData.allergies,

      disliked_foods: this.formData.dislikedFoods,

      cooking: this.formData.cookingHabits,

      food_budget: this.formData.foodBudget,

      eating_pattern: this.formData.eatingPattern,

      alcohol: this.formData.alcoholConsumption

    },

    lifestyle: {

      occupation: this.formData.occupation,

      sleep_hours: this.formData.sleepHours,

      stress_level: this.formData.stressLevel,

      water_intake: this.formData.waterIntake

    },

    mindset: {

      biggest_obstacle: this.formData.biggestObstacle,

      cravings_management: this.formData.cravingsManagement,

      checkin_frequency: this.formData.checkInFrequency

    },

    medical: {

      medical_conditions: this.formData.medicalConditions,

      medications: this.formData.medications

    }

  },

  // Only the product key is sent — the real price is decided by the server.
  productKey: this.selectedPlan.productKey

};

      const result = await createCheckoutSessionFn(payload);

      if (result?.data?.checkoutUrl) {
        // Go to the secure Stripe payment page
        window.location.href = result.data.checkoutUrl;
        return; // keep the button disabled while the browser leaves the page
      }
      throw new Error('No checkout URL returned.');

    } catch (err: any) {
      console.error('Checkout error:', err);
      this.stripeErrorMessage = err?.message
        ? `Payment could not start: ${err.message}`
        : 'Payment could not start. Please try again.';
    }
    this.isProcessingPayment = false;
  }

  /** E-book: no form needed, Stripe collects the email. */
  async buyEbook(): Promise<void> {
    if (this.isProcessingEbook) return;
    this.isProcessingEbook = true;
    try {
      const fn = httpsCallable<{ productKey: string }, { checkoutUrl: string }>(this.functions, 'createCheckoutSession');
      const result = await fn({ productKey: 'ebook' });
      if (!result?.data?.checkoutUrl) throw new Error('No checkout URL returned.');
      window.location.href = result.data.checkoutUrl;
      return;
    } catch (err: any) {
      console.error('E-book checkout error:', err);
      Swal.fire({ title: 'Payment could not start', text: err?.message || 'Please try again.', icon: 'error' });
    }
    this.isProcessingEbook = false;
  }

  /** Called when Stripe sends the customer back with ?session_id=... */
    private async confirmPayment(sessionId: string): Promise<void> {
    try {
      const fn = httpsCallable<
        { sessionId: string },
        { paid: boolean; kind: string | null; ebookUrl: string | null; receiptUrl: string | null; email: string | null; productKey: string | null }
      >(this.functions, 'verifyCheckoutSession');
      const { data } = await fn({ sessionId });

      if (!data.paid) {
        Swal.fire({ title: 'Paiement non confirmé', text: 'Votre paiement n\'a pas été confirmé. Aucun montant débité.', icon: 'warning' });
        return;
      }

      const receiptLink = data.receiptUrl
        ? `<a href="${data.receiptUrl}" target="_blank" rel="noopener" class="swal2-confirm swal2-styled" style="display:inline-block;margin:6px">Télécharger la facture</a>`
        : `<p>La facture sera envoyée sur votre email.</p>`;
      const ebookLink = false
        ? `<a href="${data.ebookUrl}" target="_blank" rel="noopener" class="swal2-confirm swal2-styled" style="display:inline-block;margin:6px">Télécharger l'e-book</a>`
        : '';

      const r = await Swal.fire({
        title: 'Paiement reçu !',
        html: `<div>${receiptLink}${ebookLink}</div><hr><p>Pour recevoir votre commande, écrivez votre WhatsApp ou votre Instagram :</p><textarea id="swal-msg" class="swal2-textarea" placeholder="Ex: +971... ou @votre_instagram"></textarea>`,
        showCancelButton: true,
        confirmButtonText: 'Envoyer le message',
        cancelButtonText: 'Fermer',
        preConfirm: () => (document.getElementById('swal-msg') as HTMLTextAreaElement)?.value?.trim() || ''
      });

      if (r.isConfirmed && r.value) {
        const subject = encodeURIComponent('Message client - ' + (data.productKey ?? 'site'));
        const body = encodeURIComponent(`${r.value}\n\nEmail: ${data.email ?? ''}\nRéférence: ${sessionId}`);
        window.location.href = `mailto:${this.CONTACT_EMAIL}?subject=${subject}&body=${body}`;
      }
    } catch (err) {
      console.error('Verify payment error:', err);
      Swal.fire({ title: 'Paiement reçu', text: 'Nous confirmons votre paiement. Vous serez contacté très bientôt.', icon: 'info' });
    }
  }
  constructor(
    private http: HttpClient,
    private route: ActivatedRoute,
    private functions: Functions,
    private firestore: Firestore
  ) {}

  /** Anonymous visit counter: one record per browser session (no name, email or IP). */
  private async trackVisit(): Promise<void> {
    try {
      if (typeof window === 'undefined') return;
      const qs = new URLSearchParams(window.location.search);
      if (qs.get('notrack') === '1') localStorage.setItem('va_skip', '1');
      if (localStorage.getItem('va_skip') === '1') return;
      const ua = navigator.userAgent || '';
      if ((navigator as any).webdriver || /bot|crawl|spider|headless|lighthouse/i.test(ua)) return;
      if (sessionStorage.getItem('va_sess')) return;
      sessionStorage.setItem('va_sess', '1');

      let vid = localStorage.getItem('va_vid');
      const isNew = !vid;
      if (!vid) {
        const c: any = window.crypto;
        vid = (c && c.randomUUID ? c.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2))
          .replace(/-/g, '').slice(0, 32);
        localStorage.setItem('va_vid', vid as string);
      }

      let src = (qs.get('utm_source') || '').toLowerCase().trim();
      const medium = (qs.get('utm_medium') || '').toLowerCase().trim();
      if (!src) {
        if (/instagram/i.test(ua)) {
          src = 'instagram';
        } else if (document.referrer) {
          let h = '';
          try { h = new URL(document.referrer).hostname.replace(/^www\./, ''); } catch { h = ''; }
          if (h && h !== window.location.hostname) {
            if (/instagram/.test(h)) src = 'instagram';
            else if (/(facebook|fb\.com|fb\.me)/.test(h)) src = 'facebook';
            else if (/google/.test(h)) src = 'google';
            else if (/tiktok/.test(h)) src = 'tiktok';
            else if (/(wa\.me|whatsapp)/.test(h)) src = 'whatsapp';
            else src = h;
          }
        }
      }
      if (!src) src = 'direct';

      await addDoc(collection(this.firestore, 'visits'), {
        ts: serverTimestamp(),
        vid: vid,
        src: src.slice(0, 60),
        medium: medium.slice(0, 40),
        device: /Mobi|Android|iPhone|iPad/i.test(ua) ? 'mobile' : 'desktop',
        new_visitor: isNew
      });
    } catch (e) {
      console.warn('visit tracking skipped', e);
    }
  }

  ngOnInit(): void {
    this.trackVisit();
        window.addEventListener('message', (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if (e.data?.type !== 'buy') return;
      if (e.data.plan === 'ebook') { this.buyEbook(); return; }
      const tier = this.pricingTiers.find(t => t.productKey === e.data.plan);
      if (tier) this.openPopup(tier);
    });
    this.route.queryParams.subscribe(params => {
      if (params['stripetest'] === '1' && !this.pricingTiers.includes(this.testTier)) {
        this.pricingTiers = [...this.pricingTiers, this.testTier];
      }

      const sessionId = params['session_id'];
      if (sessionId) {
        this.closePopup();
        window.history.replaceState({}, document.title, window.location.pathname);
        this.confirmPayment(sessionId);
      } else if (params['checkout'] === 'cancelled') {
        window.history.replaceState({}, document.title, window.location.pathname);
        Swal.fire({ title: 'Payment cancelled', text: 'No charge was made. You can try again anytime.', icon: 'info' });
      }
    });
  }

  ngAfterViewInit(): void {
    if (typeof window !== 'undefined' && 'IntersectionObserver' in window) {
      const els = document.querySelectorAll('.reveal');
      const io = new IntersectionObserver((entries) => {
        entries.forEach(e => {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            io.unobserve(e.target);
          }
        });
      }, { threshold: 0.12 });
      els.forEach(el => io.observe(el));
    }
  }

  /**
   * Pipeline de paiement avec système de traçabilité par alertes graphiques.
   */


isStep1Valid(): boolean {

  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  const phoneRegex = /^\+?[0-9\s\-()]{7,20}$/;

  const {
    name,
    email,
    phone,
    age,
    gender,
    height,
    weight,
    targetWeight,
    country,

  } = this.formData;


  if (!name || name.trim().length < 2) return false;

  if (!email || !emailRegex.test(email)) return false;

  if (!phone || !phoneRegex.test(phone)) return false;


  if (
    age === null ||
    age < 10 ||
    age > 100
  ) return false;


  if (!gender) return false;


  if (
    height === null ||
    height < 50 ||
    height > 300
  ) return false;


  if (
    weight === null ||
    weight < 20 ||
    weight > 500
  ) return false;


  if (
    targetWeight === null ||
    targetWeight < 20 ||
    targetWeight > 500
  ) return false;


  if (!country) return false;



  return true;

}

isStep2Valid(): boolean {

  const {
    weightGoal,
    targetDate,
    previousAttempts

  } = this.formData;


  if (!weightGoal || weightGoal.trim().length < 2)
    return false;


  if (!targetDate)
    return false;


  if (!previousAttempts || previousAttempts.trim().length < 5)
    return false;


  return true;

}


isStep3Valid(): boolean {

  const {
    experience,
    equipment,
    trainingDays,
    preferredTrainingTime

  } = this.formData;


  if (!experience) return false;

  if (!equipment) return false;

  if (!trainingDays) return false;

  if (!preferredTrainingTime) return false;


  return true;

}

isStep4Valid(): boolean {
  return true;
}

isStep5Valid(): boolean {
  return true;
}

isStep6Valid(): boolean {
  return true;
}

isStep7Valid(): boolean {
  return true;
}





 

  openPopup(plan?: PricingTier): void {
    this.selectedPlan = plan || this.pricingTiers.find(t => t.isPopular) || this.pricingTiers[0];
    this.currentStep = 1;
    this.isPopupVisible = true;
    this.stripeErrorMessage = '';
    this.checkoutOpened = false;
this.formData = {

  // Existing
  name: '',
  email: '',
  phone: '',
  instagram: '',

  height: null,
  weight: null,
  targetWeight: null,

  country: '',

  // PERSONAL

  age: null,
  gender: '',

  // GOALS

  weightGoal: '',
  targetDate: '',

  previousAttempts: '',
  workedBefore: '',
  didntWorkBefore: '',
  yoyoDieting: '',

  // TRAINING

  experience: '',
  equipment: '',
  trainingDays: '',
  preferredTrainingTime: '',

  injuries: '',
  activityLevel: '',

  // NUTRITION

  dietPreference: '',
  allergies: '',
  dislikedFoods: '',
  cookingHabits: '',
  foodBudget: '',
  eatingPattern: '',
  alcoholConsumption: '',

  // LIFESTYLE

  occupation: '',
  sleepHours: '',
  stressLevel: '',
  waterIntake: '',

  // MINDSET

  biggestObstacle: '',
  cravingsManagement: '',
  checkInFrequency: '',

  // MEDICAL

  medicalConditions: '',
  medications: ''

};    document.body.style.overflow = 'hidden';
  }

  closePopup(): void {
    this.isPopupVisible = false;
    this.currentStep = 1;
    this.checkoutOpened = false;
    document.body.style.overflow = '';
  }

  closeOnBackdrop(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('modal-overlay')) {
      this.closePopup();
    }
  }

goToStep(step: number): void {
  if (step === 2 && !this.isStep1Valid()) return;
  if (step === 3 && !this.isStep2Valid()) return;
  if (step === 4 && !this.isStep3Valid()) return;
  if (step === 5 && !this.isStep4Valid()) return;
  if (step === 6 && !this.isStep5Valid()) return;
  if (step === 7 && !this.isStep6Valid()) return;

  this.currentStep = step;
}

  onSubmit(): void {
    if (this.currentStep === 1) {
      this.goToStep(2);
    }
  }

  selectPlan(plan: PricingTier): void {
    this.openPopup(plan);
  }

  scrollToSection(sectionId: string): void {
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}
