// frontend/app/utils/apiError.ts

interface ApiValidationDetail {
  loc?: Array<string | number>
  msg?: string
}

interface ApiErrorPayload {
  error?: {
    code?: string
    message?: string
    detail?: string
  }
  detail?: string | Array<ApiValidationDetail | string>
  statusMessage?: string
  message?: string
}

interface FetchErrorShape {
  data?: ApiErrorPayload | string
  response?: {
    _data?: ApiErrorPayload | string
  }
  statusMessage?: string
  message?: string
}

/**
 * تشخیص پیام‌های خام و جنریک کتابخانه‌های شبکه/HTTP (مانند پیام پیش‌فرض ofetch)
 * تا به جای متن فنی انگلیسی، fallback فارسی معنادار نمایش داده شود.
 */
function isGenericHttpErrorMessage(msg: string): boolean {
  const trimmed = msg.trim()
  if (!trimmed) return true

  return (
    /^\[(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\]\s+"/i.test(trimmed) ||
    /^(?:FetchError:|Request failed|NetworkError|Failed to fetch|Load failed)/i.test(trimmed) ||
    /^(?:HTTP\s*)?[45]\d{2}(?:\s+[\w\s-]+)?$/i.test(trimmed) ||
    /:\s*[45]\d{2}\s+(?:Bad Request|Unauthorized|Forbidden|Not Found|Method Not Allowed|Conflict|Unprocessable Entity|Unprocessable Content|Too Many Requests|Internal Server Error|Bad Gateway|Service Unavailable|Gateway Timeout)/i.test(
      trimmed,
    )
  )
}

function formatDetailField(detail: ApiErrorPayload['detail']): string | null {
  if (typeof detail === 'string') {
    const cleaned = detail.trim()
    return cleaned && !isGenericHttpErrorMessage(cleaned) ? cleaned : null
  }

  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (typeof item === 'string') return item.trim()
        if (!item || typeof item !== 'object') return ''
        const msg = typeof item.msg === 'string' ? item.msg.trim() : ''
        if (!msg) return ''
        const field = Array.isArray(item.loc)
          ? item.loc.filter((part) => part !== 'body').join(' > ')
          : ''
        return field ? `${field}: ${msg}` : msg
      })
      .filter(Boolean)

    if (messages.length > 0) {
      return messages.join(' — ')
    }
  }

  return null
}

/**
 * استخراج یکپارچه و ایمن پیام خطا از پاسخ‌های FastAPI (DomainException, Validation, HTTPException)
 * و خطاهای Nitro/ofetch به ترتیب اولویت استاندارد.
 */
export function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'string') {
    const cleaned = err.trim()
    return cleaned && !isGenericHttpErrorMessage(cleaned) ? cleaned : fallback
  }

  if (!err || typeof err !== 'object') {
    return fallback
  }

  const fetchErr = err as FetchErrorShape
  const rawData = fetchErr.data ?? fetchErr.response?._data

  if (typeof rawData === 'string') {
    const cleaned = rawData.trim()
    if (cleaned && !cleaned.startsWith('<') && !isGenericHttpErrorMessage(cleaned)) {
      return cleaned
    }
  } else if (rawData && typeof rawData === 'object') {
    // ۱. اولویت اول: ساختار استاندارد DomainException و ValidationError در بک‌اند
    const domainMessage = rawData.error?.message?.trim()
    if (domainMessage) {
      return domainMessage
    }

    const domainDetail = rawData.error?.detail?.trim()
    if (domainDetail) {
      return domainDetail
    }

    // ۲. اولویت دوم: فیلد detail در HTTPException یا آرایه خطاهای Pydantic
    const detailMessage = formatDetailField(rawData.detail)
    if (detailMessage) {
      return detailMessage
    }

    // ۳. اولویت سوم: statusMessage در لایه پاسخ سرور
    const dataStatusMessage = rawData.statusMessage?.trim()
    if (dataStatusMessage && !isGenericHttpErrorMessage(dataStatusMessage)) {
      return dataStatusMessage
    }

    const dataMessage = rawData.message?.trim()
    if (dataMessage && !isGenericHttpErrorMessage(dataMessage)) {
      return dataMessage
    }
  }

  const topStatusMessage = fetchErr.statusMessage?.trim()
  if (topStatusMessage && !isGenericHttpErrorMessage(topStatusMessage)) {
    return topStatusMessage
  }

  // ۴. اولویت چهارم: err.message فقط در صورتی که متن خام HTTP نباشد
  const topMessage = fetchErr.message?.trim()
  if (topMessage && !isGenericHttpErrorMessage(topMessage)) {
    return topMessage
  }

  // ۵. متن جایگزین پیش‌فرض
  return fallback
}
