import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { copyText } from '../utils/clipboard.js';
import { inviteUrl } from '../utils/session.js';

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
      .then(({ default: QRCode }) => QRCode.toDataURL(url, { width: 360, margin: 2 }))
      .then(data => { if (current) setQr(data); })
      .catch(() => {});
    return () => { current = false; };
  }, [url]);

  return (
    <div className="share-session">
      {qr && <img className="share-qr" src={qr} alt={`QR code to join session ${code}`} />}
      <div className="session-code">
        {code.split('').map((char, i) => <div key={i} className="session-code-char">{char}</div>)}
      </div>
      <div className="share-box">
        <span className="share-box-url">{url}</span>
        <button className="btn btn-sm btn-secondary" onClick={copy}>Copy</button>
      </div>
    </div>
  );
}
