<!-- frontend/app/components/tracking/TrackingTimeline.vue -->
<script setup lang="ts">
import {
  Check,
  PackageCheck,
  Truck,
  Home,
  FileCheck2,
  XCircle,
  RotateCcw,
} from '@lucide/vue'
import { formatDate } from '~/utils/format'
import type { OrderStatus, TrackingEvent } from '~/types/domain'

type NormalizedStatus = OrderStatus | 'cancelled' | 'refunded'

type StepState = 'completed' | 'active' | 'upcoming'

interface TrackingStep {
  key: string
  title: string
  description: string
  icon: typeof FileCheck2
  state: StepState
  dateLabel?: string
}

const props = withDefaults(
  defineProps<{
    timeline?: TrackingEvent[]
    currentStatus?: NormalizedStatus | string
    createdAt?: string
  }>(),
  {
    timeline: () => [],
    currentStatus: 'registered',
    createdAt: '',
  },
)

const normalizedStatus = computed(() => String(props.currentStatus || 'registered').trim().toLowerCase())

const isCancelled = computed(() =>
  normalizedStatus.value === 'canceled' || normalizedStatus.value === 'cancelled',
)

const isRefunded = computed(() =>
  normalizedStatus.value === 'refunded' || normalizedStatus.value === 'returned',
)

const isTerminalException = computed(() => isCancelled.value || isRefunded.value)

const formattedCreatedAt = computed(() => formatDate(props.createdAt))

const isDelivered = computed(() => normalizedStatus.value === 'delivered')

const activeStepIndex = computed(() => {
  switch (normalizedStatus.value) {
    case 'delivered':
      return 3
    case 'shipped':
    case 'handed_over':
      return 2
    case 'processing':
      return 1
    case 'pending':
    case 'registered':
    default:
      return 0
  }
})

const progressPercent = computed(() => {
  return (activeStepIndex.value / 3) * 100
})

const steps = computed<TrackingStep[]>(() => {
  const definitions = [
    {
      key: 'placed',
      title: 'ثبت سفارش',
      description: 'سفارش شما با موفقیت ثبت شده است.',
      icon: FileCheck2,
      dateLabel: formattedCreatedAt.value || undefined,
    },
    {
      key: 'packing',
      title: 'در حال بسته‌بندی',
      description: 'اقلام سفارش در حال آماده‌سازی و بسته‌بندی هستند.',
      icon: PackageCheck,
    },
    {
      key: 'shipped',
      title: 'تحویل به پست',
      description: 'مرسوله به ناوگان ارسال تحویل داده شده است.',
      icon: Truck,
    },
    {
      key: 'delivered',
      title: 'تحویل به مشتری',
      description: 'سفارش به دست شما رسیده است.',
      icon: Home,
    },
  ]

  return definitions.map((def, idx) => {
    let state: StepState = 'upcoming'
    if (isDelivered.value || idx < activeStepIndex.value) {
      state = 'completed'
    } else if (idx === activeStepIndex.value) {
      state = 'active'
    }
    return {
      ...def,
      state,
    }
  })
})
</script>

<template>
  <div>
    <!-- وضعیت‌های لغو یا مرجوعی -->
    <div
      v-if="isTerminalException"
      class="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-2xl border p-5"
      :class="
        isCancelled
          ? 'border-rose/30 bg-rose/5'
          : 'border-clay/30 bg-clay/10'
      "
    >
      <div
        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
        :class="
          isCancelled
            ? 'bg-rose/15 text-rose'
            : 'bg-clay/20 text-clay'
        "
      >
        <XCircle v-if="isCancelled" class="h-6 w-6" />
        <RotateCcw v-else class="h-5 w-5" />
      </div>

      <div class="space-y-1 text-start">
        <h4 class="text-sm font-bold text-ink">
          {{ isCancelled ? 'این سفارش لغو شده است' : 'این سفارش مرجوع و تسویه شده است' }}
        </h4>
        <p class="text-xs text-muted-foreground leading-relaxed">
          {{
            isCancelled
              ? 'مراحل ارسال برای این سفارش متوقف شده است. در صورت کسر وجه، مبلغ طبق ضوابط بانکی به حساب شما بازگردانده می‌شود.'
              : 'درخواست مرجوعی و استرداد وجه برای این سفارش ثبت و تکمیل شده است.'
          }}
        </p>
        <p v-if="formattedCreatedAt" class="text-2xs text-muted-foreground/80 pt-0.5">
          تاریخ ثبت سفارش: {{ formattedCreatedAt }}
        </p>
      </div>
    </div>

    <!-- نوار پیشرفت ۴ مرحله‌ای سفارش -->
    <div v-else>
      <!-- نمایش دسکتاپ (افقی در جهت RTL) -->
      <div class="hidden md:block">
        <div class="relative grid grid-cols-4 gap-3">
          <!-- خط پایه اتصال بین مراحل -->
          <div
            aria-hidden="true"
            class="absolute top-5 inset-x-[12.5%] h-0.5 bg-sand/70 rounded-full overflow-hidden z-0"
          >
            <div
              class="h-full bg-rose transition-all duration-500 ease-out"
              :style="{ width: `${progressPercent}%` }"
            />
          </div>

          <div
            v-for="step in steps"
            :key="step.key"
            class="relative z-10 flex flex-col items-center text-center px-2"
            :aria-current="step.state === 'active' ? 'step' : undefined"
          >
            <!-- دایره وضعیت مرحله -->
            <div
              class="w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300"
              :class="[
                step.state === 'completed'
                  ? 'bg-rose text-white border-2 border-rose shadow-xs'
                  : step.state === 'active'
                    ? 'bg-white text-rose border-2 border-rose ring-4 ring-rose/15 shadow-xs'
                    : 'bg-white text-ink/30 border-2 border-sand',
              ]"
            >
              <Check v-if="step.state === 'completed'" class="w-5 h-5 stroke-[2.5]" />
              <component :is="step.icon" v-else class="w-4 h-4" />
            </div>

            <!-- عنوان و توضیح مرحله -->
            <div class="mt-3 space-y-1">
              <div class="flex flex-col items-center gap-1">
                <h4
                  class="text-xs font-bold leading-tight"
                  :class="
                    step.state === 'upcoming'
                      ? 'text-muted-foreground/70'
                      : 'text-ink'
                  "
                >
                  {{ step.title }}
                </h4>
                <span
                  v-if="step.state === 'active'"
                  class="inline-flex items-center px-2 py-0.5 rounded-full bg-rose/10 text-rose text-[10px] font-bold"
                >
                  مرحله فعلی
                </span>
              </div>

              <p
                class="text-2xs leading-relaxed max-w-[175px] mx-auto"
                :class="
                  step.state === 'upcoming'
                    ? 'text-muted-foreground/60'
                    : 'text-muted-foreground'
                "
              >
                {{ step.description }}
              </p>

              <p
                v-if="step.dateLabel"
                class="text-2xs text-muted-foreground/80 pt-0.5"
              >
                {{ step.dateLabel }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <!-- نمایش موبایل (عمودی در جهت RTL) -->
      <div class="md:hidden relative space-y-4 ps-10">
        <!-- خط عمودی پایه و بخش پرشده -->
        <div
          aria-hidden="true"
          class="absolute top-3.5 bottom-3.5 start-3.5 w-0.5 bg-sand/70 rounded-full overflow-hidden"
        >
          <div
            class="w-full bg-rose transition-all duration-500 ease-out"
            :style="{ height: `${progressPercent}%` }"
          />
        </div>

        <div
          v-for="step in steps"
          :key="`${step.key}-mobile`"
          class="relative"
          :aria-current="step.state === 'active' ? 'step' : undefined"
        >
          <!-- نشانگر دایره‌ای روی خط عمودی -->
          <div
            class="absolute -start-10 top-3 w-7 h-7 rounded-full flex items-center justify-center z-10 transition-colors"
            :class="[
              step.state === 'completed'
                ? 'bg-rose text-white border-2 border-rose shadow-2xs'
                : step.state === 'active'
                  ? 'bg-white text-rose border-2 border-rose ring-4 ring-rose/15 shadow-2xs'
                  : 'bg-white text-ink/30 border-2 border-sand',
            ]"
          >
            <Check v-if="step.state === 'completed'" class="w-3.5 h-3.5 stroke-[2.5]" />
            <component :is="step.icon" v-else class="w-3 h-3" />
          </div>

          <!-- کارت مرحله در موبایل -->
          <div
            class="rounded-2xl border p-3.5 space-y-1 transition-colors text-start"
            :class="[
              step.state === 'active'
                ? 'bg-rose/5 border-rose/35 shadow-2xs'
                : step.state === 'completed'
                  ? 'bg-white border-sand/80 shadow-2xs'
                  : 'bg-paper/60 border-sand/50',
            ]"
          >
            <div class="flex items-center justify-between gap-2">
              <h4
                class="text-xs font-bold"
                :class="
                  step.state === 'upcoming'
                    ? 'text-muted-foreground/70'
                    : 'text-ink'
                "
              >
                {{ step.title }}
              </h4>
              <span
                v-if="step.state === 'active'"
                class="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full bg-rose/10 text-rose text-[10px] font-bold"
              >
                مرحله فعلی
              </span>
              <span
                v-else-if="step.dateLabel"
                class="shrink-0 text-2xs text-muted-foreground/80"
              >
                {{ step.dateLabel }}
              </span>
            </div>

            <p
              class="text-2xs leading-relaxed"
              :class="
                step.state === 'upcoming'
                  ? 'text-muted-foreground/60'
                  : 'text-muted-foreground'
              "
            >
              {{ step.description }}
            </p>

            <p
              v-if="step.state === 'active' && step.dateLabel"
              class="text-2xs text-muted-foreground/80 pt-0.5"
            >
              {{ step.dateLabel }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
