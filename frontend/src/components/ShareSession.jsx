import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { copyText } from '../utils/clipboard.js';
import { inviteUrl } from '../utils/session.js';
import { Icon } from './Icon.jsx';

export function useCopyInvite(code) {
  const { showToast } = useApp();
  return async () => {
    showToast(await copyText(inviteUrl(code)) ? 'Link copied!' : 'Could not copy — select the link instead');
  };
}

export function ShareSession({ code }) {
  const copy = useCopyInvite(code);
  const [qr, setQr] = useState(null);
  const url = inviteUrl(code);

  useEffect(() => {
    let current = true;
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(url, { width: 360, margin: 2, color: { dark: '#17171a' } }))
      .then(data => { if (current) setQr(data); })
      .catch(() => {});
    return () => { current = false; };
  }, [url]);

  return (
    <div className="share-session">
      <div className="share-qr">{qr && <img src={qr} alt={`QR code to join session ${code}`} />}</div>
      <div>
        <p>Scan to join, or send the link.</p>
        <p className="share-url">{url}</p>
        <button className="btn btn-secondary btn-full" onClick={copy}><Icon name="copy" size={18} />Copy link</button>
      </div>
    </div>
  );
}
