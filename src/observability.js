(function bootstrapMoyeoObservability() {
  const config = window.MOYEO_RUNTIME_CONFIG?.sentry || {};
  const dsn = typeof config.dsn === 'string' ? config.dsn.trim() : '';

  window.MoyeoObservability = {
    enabled: false,
    captureException(error, context) {
      window.Sentry?.captureException?.(error, context);
    },
    captureMessage(message, level = 'info') {
      window.Sentry?.captureMessage?.(message, level);
    },
  };

  if (!dsn) return;

  // 파일 내용이 바뀌면 브라우저가 실행하지 않도록 지문(integrity)을 함께 적는다 (보안 검수 K-28).
  const script = document.createElement('script');
  script.src = 'https://browser.sentry-cdn.com/10.69.0/bundle.tracing.min.js';
  script.integrity = 'sha384-Xl/pZ2YgviohWlNZ2ipnBKfonCQ2EKaXzusUClBh8mrgAiDZa3outR+4H52ZSOz9';
  script.crossOrigin = 'anonymous';
  script.onload = () => {
    window.Sentry.init({
      dsn,
      environment: config.environment || 'production',
      release: config.release || undefined,
      tracesSampleRate: Number(config.tracesSampleRate || 0),
      sendDefaultPii: false,
    });
    window.MoyeoObservability.enabled = true;
  };
  script.onerror = () => console.warn('[moyeo] Sentry SDK를 불러오지 못했습니다.');
  document.head.appendChild(script);
})();
