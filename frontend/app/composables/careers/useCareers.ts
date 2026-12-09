import { toast } from 'vue-sonner'
import { toEn, isIranMobile } from '~/utils/format'

export interface JobPosition {
  id: string
  title: string
  enTitle: string
  department: string
  location: string
  type: string
  experience: string
  overview: string
  responsibilities: string[]
  requirements: string[]
}

export interface CulturePillar {
  title: string
  desc: string
}

export interface CareerPerk {
  iconName: 'Award' | 'Heart' | 'Laptop' | 'Target' | 'Compass' | 'Coffee'
  title: string
  desc: string
}

export const CULTURE_PILLARS: CulturePillar[] = [
  {
    title: 'وسواس در جزئیات مهندسی',
    desc: 'هیچ کوک یا میلی‌متری اتفاقی نیست. ما برای دستیابی به بالاترین استاندارد، بارها نمونه‌سازی و آزمایش می‌کنیم.',
  },
  {
    title: 'ورزشکاری آگاهانه (Mindful Athleticism)',
    desc: 'ورزش را نه تنها در محصول، بلکه در ریتم کاریمان جاری می‌سازیم. تعادل میان تحرک پرانرژی و آرامش ذهنی.',
  },
  {
    title: 'شفافیت رادیکال و اخلاق',
    desc: 'تعهد تزلزل‌ناپذیر به زنجیره تولید پاک، احترام به کرامت انسانی و الیاف پایدار دوستدار محیط زیست.',
  },
]

export const CAREER_PERKS: CareerPerk[] = [
  {
    iconName: 'Award',
    title: 'بن خرید فصلی پوشاک',
    desc: 'دریافت اعتبار خرید فصلی از جدیدترین محصولات پوشاک و اکسسوری فروشگاه کراس.',
  },
  {
    iconName: 'Heart',
    title: 'فضای کاری پویا و دوستانه',
    desc: 'محیطی آرام، حرفه‌ای و مبتنی بر احترام متقابل و رشد تیمی.',
  },
  {
    iconName: 'Laptop',
    title: 'مدل کاری منعطف و هیبرید',
    desc: 'امکان کار ترکیبی حضوری و دورکاری برای موقعیت‌های فنی همراه با تجهیزات ارگونومیک.',
  },
  {
    iconName: 'Target',
    title: 'بودجه یادگیری و توسعه فردی',
    desc: 'کمک‌هزینه سالانه جهت خرید کتب تخصصی، شرکت در ورکشاپ‌ها و دوره‌های بین‌المللی.',
  },
  {
    iconName: 'Compass',
    title: 'بیمه درمان تکمیلی جامع',
    desc: 'پوشش کامل خدمات درمانی، دندان‌پزشکی و مشاوره‌های سلامت روان برای همکاران.',
  },
  {
    iconName: 'Coffee',
    title: 'تغذیه سالم و محیط کاری آرام',
    desc: 'صبحانه و میان‌وعده‌های تازه روزانه در دفتر دلباز و آرام تهران.',
  },
]

export const JOB_POSITIONS: JobPosition[] = [
  {
    id: 'nuxt-engineer',
    title: 'مهندس ارشد فرانت‌اند Nuxt و Vue',
    enTitle: 'Senior Nuxt / Vue Frontend Engineer',
    department: 'فناوری و محصول دیجیتال',
    location: 'تهران (هیبریدی / امکان دورکاری)',
    type: 'تمام‌وقت',
    experience: '+۴ سال سابقه کار تخصصی',
    overview: 'توسعه و بهینه‌سازی استورفرانت مدرن کراس با تمرکز بر Nuxt 4، معماری تمیز کامپوننت‌ها، تایپ‌اسکریپت، عملکرد برق‌آسای Core Web Vitals و استانداردهای طراحی ادیتوریال.',
    responsibilities: [
      'پیاده‌سازی فیچرهای پیشرفته پلتفرم فروشگاهی با Nuxt 4، Tailwind CSS v4 و Pinia',
      'بهینه‌سازی کارایی رندرینگ SSR، کشینگ SWR و هیدریشن کلاینت بدون فلیکر',
      'حفظ و توسعه دیزاین سیستم ادیتوریال کراس با تمرکز بر تعاملات راست‌چین (RTL)',
      'همکاری نزدیک با تیم محصول و طراحی جهت خلق روان‌ترین تجربه خرید آنلاین در ایران',
    ],
    requirements: [
      'تسلط عمیق بر اکوسیستم Vue 3 (Composition API)، Nuxt 3/4 و Vite',
      'تخصص کامل در TypeScript، تایپ‌های دامنه و استیت منیجمنت پینیا',
      'آشنایی عملی با اصول UI/UX لوکس، میکرواینترکشن‌ها و استانداردهای دسترسی‌پذیری',
      'روحیه حل مسئله، کنجکاوی فنی و تعهد به کدنویسی تمیز و تست‌پذیر',
    ],
  },
  {
    id: 'textile-designer',
    title: 'کارشناس ارشد کنترل کیفیت و تامین پارچه',
    enTitle: 'Senior Apparel Quality & Textile Specialist',
    department: 'تامین کالا و کنترل کیفیت',
    location: 'دفتر مرکزی تهران',
    type: 'تمام‌وقت',
    experience: '+۳ سال سابقه در صنعت مد و پوشاک',
    overview: 'نظارت بر فرآیند انتخاب کالکشن، بررسی کیفیت پارچه و دوخت و اطمینان از تطابق کامل مشخصات محصولات با استانداردهای فروشگاه کراس.',
    responsibilities: [
      'ارزیابی کیفیت پارچه، ثبات رنگ و دقت دوخت پوشاک روزمره، بافت و پالتوها',
      'تدوین جدول ابعاد و سایز دقیق (سانتی‌متر) برای محصولات جدید فروشگاه',
      'همکاری مستمر با تامین‌کنندگان و کارگاه‌های دوخت برای ارتقای استاندارد محصولات',
      'بررسی بازخورد مشتریان درباره تنخور لباس‌ها و اصلاح سایزبندی',
    ],
    requirements: [
      'تجربه عملی در شناخت پارچه‌های طبیعی و ترکیبی و استانداردهای دوخت پوشاک',
      'دقت بالا در کنترل کیفی، سایزبندی و جزئیات لباس',
      'آشنایی با ترندهای پوشاک روزمره و فصلی',
      'توانایی مستندسازی و هماهنگی منظم با تیم محصول',
    ],
  },
  {
    id: 'concierge-lead',
    title: 'سرپرست پشتیبانی و تجربه مشتریان',
    enTitle: 'Customer Support & Experience Lead',
    department: 'عملیات و ارتباط با مشتریان',
    location: 'تهران (حضوری)',
    type: 'تمام‌وقت',
    experience: '+۳ سال تجربه در فروشگاه‌های آنلاین',
    overview: 'ارائه تجربه پشتیبانی صمیمی، سریع و حرفه‌ای به خریداران کراس؛ از مشاوره سایز و انتخاب لباس تا پیگیری دقیق سفارش‌ها.',
    responsibilities: [
      'پاسخ‌گویی همدلانه و حرفه‌ای به درخواست‌های خریداران از کانال‌های تلفنی، ایمیل و واتس‌اپ',
      'راهنمایی مشتریان در انتخاب سایز مناسب و هماهنگی سریع تعویض سفارش‌ها در بازه ۷ روزه',
      'جمع‌آوری و انتقال بازخوردهای کیفی مشتریان به تیم‌های محصول و فروش',
      'آموزش و سرپرستی کارشناسان پشتیبانی و حفظ لحن صمیمی فروشگاه در تعاملات',
    ],
    requirements: [
      'فن بیان قوی، مهارت‌های ارتباطی عالی و تسلط بر نگارش رسمی و محترمانه فارسی',
      'سابقه کار در حوزه خدمات مشتریان در فروشگاه‌های مد، پوشاک یا تجارت الکترونیک',
      'آشنایی با سیستم‌های تیکتینگ و CRM',
      'صبر، مسئولیت‌پذیری بالا و اشتیاق به جلب رضایت کامل مشتری',
    ],
  },
  {
    id: 'visual-director',
    title: 'عکاس و مدیر محتوای بصری مد',
    enTitle: 'Fashion Photographer & Visual Content Lead',
    department: 'محتوا و عکاسی محصول',
    location: 'دفتر مرکزی تهران',
    type: 'تمام‌وقت',
    experience: '+۳ سال سابقه در عکاسی و تولید محتوای پوشاک',
    overview: 'عکاسی محصول و استایل، ساخت محتوای بصری صفحات فروشگاه و نمایش دقیق رنگ و بافت واقعی لباس‌ها برای خریداران آنلاین.',
    responsibilities: [
      'اجرای پروژه‌های عکاسی لباس و اکسسوری با نورپردازی طبیعی و دقیق',
      'نظارت بر تولید محتوای شبکه‌های اجتماعی و ویترین صفحات فروشگاه',
      'همکاری با تیم مد و استایلینگ برای نمایش تنخور واقعی لباس‌ها در سایزهای مختلف',
      'حفظ یکپارچگی بصری در سراسر فروشگاه آنلاین کراس',
    ],
    requirements: [
      'پورتفولیوی قدرتمند در زمینه آرت‌دایرکشن مد و فشن ادیتوریال',
      'دید عکاسی ممتاز، درک نورپردازی، رنگ‌بندی و تایپوگرافی معاصر',
      'تسلط کامل بر نرم‌افزارهای ادوبی (Photoshop, Illustrator, Premiere/InDesign)',
      'توانایی رهبری تیم‌های خلاق و اجرای خروجی‌های دقیق در زمان‌بندی مشخص',
    ],
  },
]

export function useCareers() {
  const activeJob = ref<JobPosition | null>(null)
  const expandedJobId = ref<string | null>('nuxt-engineer')
  const isApplying = ref(false)

  const applicantName = ref('')
  const applicantPhone = ref('')
  const applicantEmail = ref('')
  const applicantPortfolio = ref('')
  const applicantCoverNote = ref('')
  const resumeFileName = ref<string | null>(null)
  const formError = ref<string | null>(null)
  const isSubmitting = ref(false)

  const toggleJob = (id: string) => {
    expandedJobId.value = expandedJobId.value === id ? null : id
  }

  const openApplyModal = (job: JobPosition) => {
    activeJob.value = job
    isApplying.value = true
    formError.value = null
  }

  const closeApplyModal = () => {
    isApplying.value = false
  }

  const handleFileSimulate = () => {
    resumeFileName.value = 'Resume_CV_2026.pdf'
  }

  const handleSubmitApplication = async () => {
    if (isSubmitting.value) return
    if (!applicantName.value.trim()) {
      formError.value = 'لطفاً نام و نام خانوادگی خود را وارد فرمایید.'
      return
    }
    const phone = toEn(applicantPhone.value.trim())
    if (!isIranMobile(phone)) {
      formError.value = 'لطفاً شماره موبایل معتبر ایران (مثال: ۰۹۱۲۳۴۵۶۷۸۹) وارد فرمایید.'
      return
    }
    const email = toEn(applicantEmail.value.trim())
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      formError.value = 'لطفاً آدرس ایمیل معتبر وارد فرمایید.'
      return
    }

    isSubmitting.value = true
    formError.value = null

    await new Promise(resolve => setTimeout(resolve, 600))

    isSubmitting.value = false
    isApplying.value = false
    toast.success('درخواست همکاری شما با موفقیت ثبت شد. تیم منابع انسانی کراس با شما تماس خواهد گرفت.')

    applicantName.value = ''
    applicantPhone.value = ''
    applicantEmail.value = ''
    applicantPortfolio.value = ''
    applicantCoverNote.value = ''
    resumeFileName.value = null
  }

  return {
    activeJob,
    expandedJobId,
    isApplying,
    applicantName,
    applicantPhone,
    applicantEmail,
    applicantPortfolio,
    applicantCoverNote,
    resumeFileName,
    formError,
    isSubmitting,
    toggleJob,
    openApplyModal,
    closeApplyModal,
    handleFileSimulate,
    handleSubmitApplication,
  }
}
