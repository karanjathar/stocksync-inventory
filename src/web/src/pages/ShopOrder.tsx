import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { api, ApiError, errorText } from '../api/client';
import { money } from '../format';
import { isSafePaymentUrl, redirectTo } from '../redirect';
import { Badge, Card, ErrorBanner } from '../components/ui';
import type { PublicOrderStatus } from '../api/types';
import { LanguageSwitch, useT } from '../i18n';
import type { Key } from '../i18n/en';

const POLL_MS = 3000;
const GIVE_UP_MS = 2 * 60_000;

const waiting = (o: PublicOrderStatus) => o.paymentMethod === 'ONLINE' && o.paymentStatus === 'UNPAID' && o.status !== 'CANCELLED';

/** Public order page (/shop/order/:token): shows live status and keeps polling while an online payment is pending. */
export function ShopOrder() {
  const { t } = useT();
  const { token = '' } = useParams();
  const [search] = useSearchParams();
  const [order, setOrder] = useState<PublicOrderStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [renewing, setRenewing] = useState(false);
  // The redirect query is only a hint for the wording — payment state always comes from the server (webhook).
  const redirectedAsPaid = search.get('razorpay_payment_link_status') === 'paid';

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const load = async () => {
      let again = false;
      try {
        const o = await api<PublicOrderStatus>(`/public/orders/${encodeURIComponent(token)}`);
        if (stopped) return;
        setOrder(o);
        setError(null);
        again = waiting(o);
      } catch (err) {
        if (stopped) return;
        if (err instanceof ApiError && err.status === 404) { setNotFound(true); return; }
        setError(errorText(err));
        again = true; // transient failure: keep trying within the time limit
      }
      if (!again) return;
      if (Date.now() - started >= GIVE_UP_MS) { setGaveUp(true); return; }
      timer = setTimeout(() => { void load(); }, POLL_MS);
    };
    void load();
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, [token]);

  /** The first link expired or was abandoned: ask for an open link (or a fresh one) and go pay. */
  const renew = async () => {
    setRenewing(true);
    setError(null);
    try {
      const res = await api<{ paymentUrl: string }>(`/public/orders/${encodeURIComponent(token)}/payment-link`, { body: {} });
      if (isSafePaymentUrl(res.paymentUrl)) redirectTo(res.paymentUrl);
      else setError(t('so.payFail'));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setRenewing(false);
    }
  };

  if (notFound) {
    return <Shell><Card><p>{t('so.notFound1')} <Link to="/shop">{t('so.notFound2')}</Link>.</p></Card></Shell>;
  }
  if (!order) return <Shell>{error ? <ErrorBanner error={error} /> : <p className="muted">{t('so.loading')}</p>}</Shell>;

  const total = money(order.totalCents, order.currency);
  const payUrl = isSafePaymentUrl(order.paymentUrl) ? order.paymentUrl : undefined;
  return (
    <Shell shop={order.shop}>
      <Card>
        <div className="row">
          <h1 style={{ fontSize: '1.4rem' }}>{t('so.order', { n: order.number })}</h1>
          <span className="spacer" />
          <Badge tone={order.status === 'CANCELLED' ? 'bad' : order.paymentStatus === 'PAID' ? 'good' : 'warn'}>{t(`so.status.${order.status}` as Key)}</Badge>
        </div>
        <ErrorBanner error={error} />
        <Message order={order} gaveUp={gaveUp} redirectedAsPaid={redirectedAsPaid} />
        {waiting(order) && (payUrl ? (
          <p><a className="primary" role="link" href={payUrl} style={{ display: 'inline-block', padding: '8px 14px', borderRadius: 8, textDecoration: 'none' }}>{t('so.payNow', { total })}</a></p>
        ) : (
          <p><button className="primary" disabled={renewing} onClick={() => void renew()}>{renewing ? t('so.creating') : t('so.newLink', { total })}</button></p>
        ))}
        {order.invoiceAvailable && (
          <p><a href={`/api/public/orders/${encodeURIComponent(token)}/invoice.pdf`} target="_blank" rel="noopener noreferrer">{t('so.invoice')}</a></p>
        )}
        <ul className="feed">
          {order.items.map((i) => <li key={i.name}>{i.quantity} × {i.name}</li>)}
        </ul>
        <div className="row"><strong>{t('so.total')}</strong><span className="spacer" /><strong>{total}</strong></div>
      </Card>
    </Shell>
  );
}

function Shell({ children, shop }: { children: React.ReactNode; shop?: string }) {
  const { t } = useT();
  return (
    <div>
      <header className="shop-head"><h1 style={{ fontSize: 'clamp(1.1rem, 4vw, 1.5rem)' }}>{t('so.title')}</h1><span className="spacer" /><LanguageSwitch /><Link to={shop && shop !== 'default' ? `/shop/${shop}` : '/shop'}>{t('so.back')}</Link></header>
      <div className="shop-layout" style={{ gridTemplateColumns: '1fr', maxWidth: 640 }}><div className="grid">{children}</div></div>
    </div>
  );
}

function Message({ order, gaveUp, redirectedAsPaid }: { order: PublicOrderStatus; gaveUp: boolean; redirectedAsPaid: boolean }) {
  const { t } = useT();
  if (order.status === 'CANCELLED') {
    const refundNote = order.paymentStatus === 'REFUND_DUE' ? t('so.cancelledRefundDue') : order.paymentStatus === 'REFUNDED' ? t('so.cancelledRefunded') : '';
    return <div className="banner error">{t('so.cancelled')}{refundNote}</div>;
  }
  if (order.paymentStatus === 'REFUNDED') return <div className="banner ok" role="status">{t('so.refunded')}</div>;
  if (order.paymentStatus === 'REFUND_DUE') return <div className="banner error">{t('so.refundDue')}</div>;
  if (order.paymentStatus === 'PAID') {
    return order.status === 'PENDING'
      ? <div className="banner ok" role="status">{t('so.paidPending')}</div>
      : <div className="banner ok" role="status">{order.status === 'FULFILLED' ? t('so.paidFulfilled') : t('so.paidConfirmed')}</div>;
  }
  if (order.paymentMethod === 'ONLINE') {
    if (redirectedAsPaid && !gaveUp) return <p>{t('so.confirming')}</p>;
    if (gaveUp) return <div className="banner error">{t('so.waitingConfirm')}</div>;
    return <p>{t('so.waiting')}</p>;
  }
  return (
    <div className="banner ok">
      {t('so.codPlaced')}{' '}
      {order.status === 'PENDING' ? t('so.codPending') : order.status === 'FULFILLED' ? t('so.codFulfilled') : t('so.codConfirmed')}
    </div>
  );
}
