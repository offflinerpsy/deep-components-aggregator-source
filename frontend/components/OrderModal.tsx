"use client"

import { useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ArrowRight, Check, CheckCircle, X } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"

interface WarehouseInfo {
  id: string
  name: string
  stock: number
  minPrice: number
  eta: string
}

interface OrderModalProps {
  isOpen: boolean
  onClose: () => void
  product: {
    mpn: string
    manufacturer: string
    bestPrice: number
  }
  quantity: number
  unitPrice?: number // Цена за единицу с учётом выбранного склада и количества
  warehouse?: WarehouseInfo | null // Выбранный склад
}

const PERSONAL_DATA_CONSENT_VERSION = "2026-08-12"

export default function OrderModal({ isOpen, onClose, product, quantity, unitPrice, warehouse }: OrderModalProps) {
  const formId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const [step, setStep] = useState<'contact' | 'register'>('contact')
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    username: '',
    password: '',
    passwordConfirm: '',
    comment: ''
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitSuccess, setSubmitSuccess] = useState(false)
  const [orderCode, setOrderCode] = useState<string | null>(null)
  const [registrationChoice, setRegistrationChoice] = useState<'guest' | 'account' | null>(null)
  const [resendLoading, setResendLoading] = useState(false)
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  const [resendError, setResendError] = useState<string | null>(null)
  const [hasPersonalDataConsent, setHasPersonalDataConsent] = useState(false)
  const [registrationPendingVerification, setRegistrationPendingVerification] = useState(false)

  // Сброс состояния при открытии модалки
  useEffect(() => {
    if (isOpen) {
      setStep('contact')
      setErrors({})
      setSubmitSuccess(false)
      setOrderCode(null)
      setRegistrationChoice(null)
      setHasPersonalDataConsent(false)
      setRegistrationPendingVerification(false)
    }
  }, [isOpen])

  const handleClose = () => {
    setStep('contact')
    setErrors({})
    setRegistrationChoice(null)
    setResendLoading(false)
    setResendMessage(null)
    setResendError(null)
    setOrderCode(null)
    setHasPersonalDataConsent(false)
    setRegistrationPendingVerification(false)
    setFormData({
      name: '',
      email: '',
      phone: '',
      username: '',
      password: '',
      passwordConfirm: '',
      comment: ''
    })
    onClose()
  }

  useEffect(() => {
    if (!isOpen) return

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 0)
    document.body.style.overflow = "hidden"

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        handleClose()
        return
      }

      if (event.key !== "Tab" || !dialogRef.current) return
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute("hidden"))
      if (!focusable.length) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener("keydown", handleKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener("keydown", handleKeyDown)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus()
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  // Используем переданную цену или fallback на bestPrice
  const effectivePrice = unitPrice ?? product.bestPrice
  const total = effectivePrice * quantity

  const validateContact = () => {
    const newErrors: Record<string, string> = {}

    if (!formData.name.trim()) newErrors.name = 'Укажите имя'
    if (!formData.email.trim()) newErrors.email = 'Укажите email'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) newErrors.email = 'Некорректный email'
    if (!formData.phone.trim()) newErrors.phone = 'Укажите телефон'
    else if (!/^\+[1-9]\d{1,14}$/.test(formData.phone)) newErrors.phone = 'Укажите корректный номер телефона'

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const validateForm = (requireConsent = false): boolean => {
    const newErrors: Record<string, string> = {};

    // Контактные данные всегда обязательны
    if (!formData.name.trim()) newErrors.name = 'Имя обязательно';
    if (!formData.email.trim()) newErrors.email = 'Email обязателен';
    if (!formData.phone.trim()) newErrors.phone = 'Телефон обязателен';
    if (requireConsent && !hasPersonalDataConsent) {
      newErrors.personalDataConsent = 'Подтвердите согласие на обработку персональных данных, чтобы отправить заявку.';
    }

    // Валидация email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (formData.email && !emailRegex.test(formData.email)) {
      newErrors.email = 'Неверный формат email';
    }

    // Данные для аккаунта (только если выбрано создание аккаунта)
    if (registrationChoice === 'account') {
      // username в API не требуется — поле остаётся опциональным для UX
      if (!formData.password) newErrors.password = 'Пароль обязателен для создания аккаунта';
      if (!formData.passwordConfirm) newErrors.passwordConfirm = 'Подтвердите пароль';

      if (formData.password && formData.password.length < 8) {
        newErrors.password = 'Пароль должен содержать минимум 8 символов';
      }

      if (formData.password && formData.passwordConfirm && formData.password !== formData.passwordConfirm) {
        newErrors.passwordConfirm = 'Пароли не совпадают';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNextStep = () => {
    if (validateForm()) {
      setStep('register')
    }
  }

  const handleSubmitOrder = async () => {
    if (!validateForm(true)) return

    setIsSubmitting(true)

    try {
      // Схема заказа принимает эти поля после согласованной backend-правки.
      const meta: Record<string, string | number> = {}
      const consentAt = new Date().toISOString()
      meta.consent_version = PERSONAL_DATA_CONSENT_VERSION
      meta.consent_at = consentAt
      if (formData.comment?.trim()) {
        meta.comment = formData.comment.trim()
      }
      const orderPayload = {
        customer: {
          name: formData.name,
          contact: {
            email: formData.email,
            phone: formData.phone
          }
        },
        item: {
          mpn: product.mpn,
          manufacturer: product.manufacturer,
          qty: quantity
        },
        ...(Object.keys(meta).length > 0 && { meta })
      }

      // Account registration is optional: a verification-pending user must
      // still be able to submit this request as a guest.
      if (registrationChoice === 'account') {
        const regRes = await fetch('/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            email: formData.email,
            password: formData.password,
            confirmPassword: formData.passwordConfirm,
            name: formData.name,
            consent_version: PERSONAL_DATA_CONSENT_VERSION,
            consent_at: consentAt,
          })
        })

        if (!regRes.ok) {
          setErrors((prev) => ({
            ...prev,
            submit: regRes.status === 409
              ? 'Аккаунт с этим email уже существует. Войдите или отправьте заявку без аккаунта.'
              : 'Не удалось создать аккаунт. Можно отправить заявку без аккаунта или повторить позже.',
          }))
          setIsSubmitting(false)
          return
        }

        const responseContentType = regRes.headers.get('content-type') || ''
        const registration = responseContentType.includes('application/json')
          ? await regRes.json().catch(() => null) as { verificationRequired?: boolean } | null
          : null
        // The current registration contract is verification-first. Treat an
        // incomplete successful body as pending too; a missing field must not
        // silently restore the old auto-login behaviour.
        const verificationRequired = registration?.verificationRequired !== false
        setRegistrationPendingVerification(verificationRequired)

        // Preserve compatibility with old responses that explicitly did not
        // require verification. New registrations must not auto-login.
        if (!verificationRequired) {
          const loginRes = await fetch('/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ email: formData.email, password: formData.password })
          })

          if (!loginRes.ok) {
            setErrors((prev) => ({ ...prev, submit: 'Аккаунт создан, но автоматический вход не выполнен. Войдите в кабинет и повторите заявку.' }))
            setIsSubmitting(false)
            return
          }
        }
      }

      // Создание заказа (всегда выполняется, независимо от регистрации)
      const orderRes = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(orderPayload)
      })

      if (!orderRes.ok) {
        const contentType = orderRes.headers.get('content-type') || ''
        const payload = contentType.includes('application/json') ? await orderRes.json() : { error: await orderRes.text() }
        const details = Array.isArray(payload.errors)
          ? payload.errors.map((entry: { field?: string; message?: string }) => [entry.field, entry.message].filter(Boolean).join(': ')).join('; ')
          : null
        setErrors({ submit: details || payload.message || payload.error || `Ошибка отправки заявки (${orderRes.status})` })
        setIsSubmitting(false)
        return
      }

      const orderData = await orderRes.json().catch(() => ({}))
      setOrderCode(orderData.order_code || orderData.orderId || null)
      setSubmitSuccess(true)
    } catch {
      setErrors({ submit: 'Ошибка подключения к серверу' })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleResendVerification = async () => {
    if (!formData.email) return
    setResendLoading(true)
    setResendMessage(null)
    setResendError(null)
    try {
      const res = await fetch('/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: formData.email })
      })
      if (res.ok) {
        setResendMessage('Если этот адрес ожидает подтверждения, письмо будет отправлено.')
      } else if (res.status === 429) {
        setResendError('Слишком часто. Повторите запрос позже.')
      } else {
        setResendError('Не удалось обработать запрос. Повторите позже.')
      }
    } catch {
      setResendError('Не удалось подключиться к серверу')
    } finally {
      setResendLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${formId}-title`}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto border border-border bg-background p-5 shadow-2xl sm:p-7"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="eyebrow">Запрос на поставку</p>
            <h2 id={`${formId}-title`} className="mt-2 text-2xl font-semibold text-foreground">Заявка на поставку</h2>
          </div>
          <button
            onClick={handleClose}
            aria-label="Закрыть форму"
            ref={closeButtonRef}
            type="button"
            className="grid size-11 place-items-center border border-border text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.96]"
          >
            <X size={20} />
          </button>
        </div>

        {submitSuccess ? (
          <div className="py-12 text-center">
            <div className="mx-auto mb-5 flex size-16 items-center justify-center border border-border bg-primary/20 text-foreground">
              <CheckCircle size={34} weight="regular" />
            </div>
            <h3 className="mb-2 text-xl font-semibold text-foreground">Заявка принята</h3>
            <p className="text-sm text-muted-foreground">Менеджер проверит цену, остаток и срок поставки.</p>
            {orderCode && <p className="mt-3 font-mono text-xs text-foreground">Номер: {orderCode}</p>}
            {registrationChoice === 'account' && (
              <div className="mt-6 border-y border-border py-4 text-left">
                <p className="text-sm text-muted-foreground">
                  {registrationPendingVerification
                    ? 'Аккаунт создан. Подтвердите email, затем войдите в кабинет. Эта заявка отправлена по указанным контактам.'
                    : 'Аккаунт создан, заявка уже привязана к вашему кабинету.'}
                </p>
                {registrationPendingVerification && (
                  <div className="mt-4">
                    <button type="button" onClick={handleResendVerification} disabled={resendLoading} className="min-h-11 text-sm font-medium underline decoration-primary underline-offset-4 disabled:opacity-60">
                      {resendLoading ? 'Отправляем...' : 'Отправить письмо ещё раз'}
                    </button>
                    {resendMessage && <p role="status" className="mt-2 text-xs text-muted-foreground">{resendMessage}</p>}
                    {resendError && <p role="alert" className="mt-2 text-xs text-destructive">{resendError}</p>}
                  </div>
                )}
              </div>
            )}
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              {registrationChoice === 'account' && (
                registrationPendingVerification
                  ? <Link href="/login" className="inline-flex h-11 items-center justify-center bg-foreground px-5 text-sm font-medium text-background">Войти после подтверждения</Link>
                  : <Link href="/account" className="inline-flex h-11 items-center justify-center bg-foreground px-5 text-sm font-medium text-background">Открыть мои заявки</Link>
              )}
              <Button variant="outline" onClick={handleClose} className="h-11 rounded-none px-5">Закрыть</Button>
            </div>
          </div>
        ) : (
          <>
            {/* Order Summary */}
            <div className="mb-6 border border-border bg-muted/30 p-4">
              <div className="text-sm text-muted-foreground mb-2">Позиция в заявке:</div>
              <div className="flex items-baseline justify-between mb-1">
                <span className="font-mono text-sm font-medium text-foreground">{product.mpn}</span>
                <span className="text-xs text-muted-foreground">{product.manufacturer}</span>
              </div>
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">Количество: {quantity} шт</span>
                <span className="text-lg font-semibold text-foreground">
                  ₽{total.toLocaleString('ru-RU', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Step Indicator */}
            <div className="flex items-center justify-center mb-6 gap-2">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold ${
                step === 'contact' ? 'bg-foreground text-background' : 'bg-primary text-primary-foreground'
              }`}>
                {step === 'contact' ? '1' : <Check size={15} />}
              </div>
              <div className="w-12 h-0.5 bg-border" />
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold ${
                step === 'register' ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground'
              }`}>
                2
              </div>
            </div>

            {step === 'contact' && (
              <div className="space-y-4">
                <div>
                  <label htmlFor={`${formId}-name`} className="block text-sm font-medium text-foreground mb-1">Имя *</label>
                  <input
                    id={`${formId}-name`}
                    name="name"
                    type="text"
                    autoComplete="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full border border-border bg-background px-3 py-2 focus:outline-none focus:ring-1 focus:ring-foreground"
                    placeholder="Иван Иванов"
                    required
                    aria-required="true"
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? `${formId}-name-error` : undefined}
                  />
                  {errors.name && <p id={`${formId}-name-error`} role="alert" className="text-xs text-red-500 mt-1">{errors.name}</p>}
                </div>

                <div>
                  <label htmlFor={`${formId}-email`} className="block text-sm font-medium text-foreground mb-1">Email *</label>
                  <input
                    id={`${formId}-email`}
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full border border-border bg-background px-3 py-2 focus:outline-none focus:ring-1 focus:ring-foreground"
                    placeholder="ivan@example.com"
                    required
                    aria-required="true"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? `${formId}-email-error` : undefined}
                  />
                  {errors.email && <p id={`${formId}-email-error`} role="alert" className="text-xs text-red-500 mt-1">{errors.email}</p>}
                </div>

                <div>
                  <label htmlFor={`${formId}-phone`} className="block text-sm font-medium text-foreground mb-1">Телефон *</label>
                  <input
                    id={`${formId}-phone`}
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full border border-border bg-background px-3 py-2 focus:outline-none focus:ring-1 focus:ring-foreground"
                    required
                    aria-required="true"
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={errors.phone ? `${formId}-phone-error` : undefined}
                  />
                  {errors.phone && <p id={`${formId}-phone-error`} role="alert" className="text-xs text-red-500 mt-1">{errors.phone}</p>}
                </div>

                <div>
                  <label htmlFor={`${formId}-comment`} className="block text-sm font-medium text-foreground mb-1">Комментарий к заявке</label>
                  <textarea
                    id={`${formId}-comment`}
                    name="comment"
                    value={formData.comment}
                    onChange={(e) => setFormData({ ...formData, comment: e.target.value })}
                    rows={3}
                    maxLength={500}
                    className="w-full resize-none border border-border bg-background px-3 py-2 focus:outline-none focus:ring-1 focus:ring-foreground"
                    placeholder="Город доставки, требуемый срок или другие условия"
                  />
                  <div className="text-xs text-muted-foreground mt-1 text-right">
                    {formData.comment.length}/500
                  </div>
                </div>

                <Button onClick={handleNextStep} className="w-full rounded-none bg-foreground text-background hover:bg-foreground/90">
                  Далее <ArrowRight size={16} />
                </Button>
              </div>
            )}

            {step === 'register' && (
              <div className="space-y-4">
                <div className="mb-6">
                  <h3 className="text-lg font-semibold text-foreground mb-4">Как сохранить заявку:</h3>

                  <div className="space-y-3">
                    <label className="flex cursor-pointer items-start gap-3 border border-border p-4 transition-colors hover:bg-muted/30">
                      <input
                        type="radio"
                        name="registrationChoice"
                        value="guest"
                        checked={registrationChoice === 'guest'}
                        onChange={(e) => setRegistrationChoice(e.target.value as 'guest' | 'account')}
                        className="mt-1"
                      />
                      <div>
                        <div className="font-medium text-foreground">Отправить без аккаунта</div>
                        <div className="text-sm text-muted-foreground">Менеджер свяжется по указанным контактам.</div>
                      </div>
                    </label>

                    <label className="flex cursor-pointer items-start gap-3 border border-border p-4 transition-colors hover:bg-muted/30">
                      <input
                        type="radio"
                        name="registrationChoice"
                        value="account"
                        checked={registrationChoice === 'account'}
                        onChange={(e) => setRegistrationChoice(e.target.value as 'guest' | 'account')}
                        className="mt-1"
                      />
                      <div>
                        <div className="font-medium text-foreground">Создать личный кабинет</div>
                        <div className="text-sm text-muted-foreground">Подтвердите email, затем сможете войти и смотреть статусы заявок.</div>
                      </div>
                    </label>
                  </div>
                </div>

                {registrationChoice === 'account' && (
                  <div className="space-y-4 border border-border bg-muted/30 p-4">
                    <h4 className="font-medium text-foreground">Пароль для входа в кабинет</h4>

                    <div>
                      <label htmlFor={`${formId}-password`} className="block text-sm font-medium text-foreground mb-1">Пароль *</label>
                      <input
                        id={`${formId}-password`}
                        name="password"
                        type="password"
                        autoComplete="new-password"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className="w-full border border-border bg-background px-3 py-2 focus:outline-none focus:ring-1 focus:ring-foreground"
                        placeholder="••••••••"
                        required
                        aria-required="true"
                        aria-invalid={Boolean(errors.password)}
                        aria-describedby={errors.password ? `${formId}-password-error` : undefined}
                      />
                      {errors.password && <p id={`${formId}-password-error`} role="alert" className="text-xs text-red-500 mt-1">{errors.password}</p>}
                    </div>

                    <div>
                      <label htmlFor={`${formId}-password-confirm`} className="block text-sm font-medium text-foreground mb-1">Подтвердите пароль *</label>
                      <input
                        id={`${formId}-password-confirm`}
                        name="passwordConfirm"
                        type="password"
                        autoComplete="new-password"
                        value={formData.passwordConfirm}
                        onChange={(e) => setFormData({ ...formData, passwordConfirm: e.target.value })}
                        className="w-full border border-border bg-background px-3 py-2 focus:outline-none focus:ring-1 focus:ring-foreground"
                        placeholder="••••••••"
                        required
                        aria-required="true"
                        aria-invalid={Boolean(errors.passwordConfirm)}
                        aria-describedby={errors.passwordConfirm ? `${formId}-password-confirm-error` : undefined}
                      />
                      {errors.passwordConfirm && <p id={`${formId}-password-confirm-error`} role="alert" className="text-xs text-red-500 mt-1">{errors.passwordConfirm}</p>}
                    </div>

                    <div className="space-y-1 text-sm text-muted-foreground">
                      <p className="flex items-center gap-2"><Check size={15} /> Email используется как логин</p>
                      <p className="flex items-center gap-2"><Check size={15} /> Заявка привязывается к кабинету</p>
                    </div>
                  </div>
                )}

                <div className="border border-border bg-muted/20 p-4">
                  <div className="flex min-h-11 items-start gap-3">
                    <input
                      id={`${formId}-personal-data-consent`}
                      name="personalDataConsent"
                      type="checkbox"
                      checked={hasPersonalDataConsent}
                      onChange={(event) => {
                        setHasPersonalDataConsent(event.target.checked)
                        if (event.target.checked) {
                          setErrors((previous) => {
                            const { personalDataConsent, ...remaining } = previous
                            return remaining
                          })
                        }
                      }}
                      required
                      aria-required="true"
                      aria-invalid={Boolean(errors.personalDataConsent)}
                      aria-describedby={`${formId}-personal-data-consent-description${errors.personalDataConsent ? ` ${formId}-personal-data-consent-error` : ''}`}
                      className="mt-1 size-5 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    />
                    <div className="min-w-0">
                      <label htmlFor={`${formId}-personal-data-consent`} className="cursor-pointer text-sm font-medium leading-5 text-foreground">
                        Даю согласие на обработку персональных данных для рассмотрения этой заявки.
                      </label>
                      <p id={`${formId}-personal-data-consent-description`} className="mt-1 text-xs leading-5 text-muted-foreground">
                        Перед отправкой ознакомьтесь с {" "}
                        <Link href="/page/consent" className="font-medium text-foreground underline decoration-primary underline-offset-4">
                          согласием на обработку персональных данных
                        </Link>{" "}
                        и {" "}
                        <Link href="/page/privacy" className="font-medium text-foreground underline decoration-primary underline-offset-4">
                          политикой обработки персональных данных
                        </Link>.
                      </p>
                    </div>
                  </div>
                  {errors.personalDataConsent && (
                    <p id={`${formId}-personal-data-consent-error`} role="alert" className="mt-2 text-sm text-destructive">
                      {errors.personalDataConsent}
                    </p>
                  )}
                </div>

                {errors.submit && (
                  <div role="alert" className="border border-red-200 bg-red-50 p-3 dark:border-red-900/50 dark:bg-red-950/30">
                    <p className="text-sm text-red-700 dark:text-red-300">{errors.submit}</p>
                    {registrationChoice === 'account' && (
                      <button
                        type="button"
                        onClick={() => {
                          setRegistrationChoice('guest')
                          setErrors((previous) => {
                            const { submit, password, passwordConfirm, ...remaining } = previous
                            return remaining
                          })
                        }}
                        className="mt-3 min-h-11 text-sm font-medium text-foreground underline decoration-primary underline-offset-4"
                      >
                        Отправить заявку без аккаунта
                      </button>
                    )}
                  </div>
                )}

                <div className="flex gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setStep('contact')}
                    className="flex-1"
                  >
                    <ArrowLeft size={16} /> Назад
                  </Button>
                  <Button
                    onClick={handleSubmitOrder}
                    disabled={isSubmitting || !registrationChoice}
                    className="flex-1 rounded-none bg-foreground text-background hover:bg-foreground/90"
                  >
                    {isSubmitting ? 'Отправка...' : 'Отправить заявку'}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
