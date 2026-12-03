import { useEffect, useRef, useState } from 'react';

// Firma con el dedo o el lápiz. Devuelve una imagen PNG (data URL) o null.
export default function Firma({ value, onChange, disabled }) {
  const ref = useRef(null);
  const dibujando = useRef(false);
  const [vacia, setVacia] = useState(!value);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const k = window.devicePixelRatio || 1;
    c.width = c.clientWidth * k;
    c.height = c.clientHeight * k;
    const ctx = c.getContext('2d');
    ctx.scale(k, k);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111';
    if (value) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, c.clientWidth, c.clientHeight);
      img.src = value;
    }
    // eslint-disable-next-line
  }, []);

  const pos = (e) => {
    const r = ref.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const ini = (e) => {
    if (disabled) return;
    ref.current.setPointerCapture(e.pointerId);
    dibujando.current = true;
    const { x, y } = pos(e);
    const ctx = ref.current.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
  };
  const mov = (e) => {
    if (!dibujando.current) return;
    const { x, y } = pos(e);
    const ctx = ref.current.getContext('2d');
    ctx.lineTo(x, y);
    ctx.stroke();
  };
  const fin = () => {
    if (!dibujando.current) return;
    dibujando.current = false;
    setVacia(false);
    onChange(ref.current.toDataURL('image/png'));
  };
  const borrar = () => {
    const c = ref.current;
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
    setVacia(true);
    onChange(null);
  };

  return (
    <div>
      <canvas ref={ref} className="sig" onPointerDown={ini} onPointerMove={mov} onPointerUp={fin} onPointerCancel={fin} style={disabled ? { opacity: 0.8 } : undefined} />
      {!disabled && (
        <div className="row small" style={{ marginTop: 6 }}>
          <span className="muted grow">{vacia ? 'Firma aquí con el dedo o el lápiz' : 'Firma capturada'}</span>
          <button type="button" className="btn sm" onClick={borrar}>Borrar firma</button>
        </div>
      )}
    </div>
  );
}
