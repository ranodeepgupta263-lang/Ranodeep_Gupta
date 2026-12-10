import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import {
  AR_PHOTO_IDS,
  AR_PHOTO_META,
  AR_WARRANTY_PRICE,
  arImgUrl,
  type ApertureCamera,
  type PhotoKey,
} from '../utils/apertureData';
import { computeKitAddOn, formatEuro } from '../utils/apertureMath';

export interface DrawerAddPayload {
  camera: ApertureCamera;
  shooterKit: boolean;
  warranty: boolean;
  totalPrice: number;
  sourceRect: DOMRect | null;
}

interface ApertureDrawerProps {
  camera: ApertureCamera | null;
  cameraIndex: number;
  totalCameras: number;
  onClose: () => void;
  onAddToCart: (payload: DrawerAddPayload) => void;
  onOpenLightbox: (photoKey: PhotoKey, cameraName: string) => void;
}

export function ApertureDrawer({
  camera,
  cameraIndex,
  totalCameras,
  onClose,
  onAddToCart,
  onOpenLightbox,
}: ApertureDrawerProps) {
  const [shooterKit, setShooterKit] = useState(false);
  const [warranty, setWarranty] = useState(false);
  const [addedState, setAddedState] = useState(false);
  const [displayPrice, setDisplayPrice] = useState(0);

  const plateImgRef = useRef<HTMLImageElement | null>(null);
  const tiltWrapRef = useRef<HTMLDivElement | null>(null);
  const priceAnimRef = useRef<number | null>(null);
  const prevPriceRef = useRef<number>(0);

  const kitAddOn = camera ? computeKitAddOn(camera.price) : 0;
  const targetPrice = camera
    ? camera.price + (shooterKit ? kitAddOn : 0) + (warranty ? AR_WARRANTY_PRICE : 0)
    : 0;

  // Reset options whenever a new camera opens
  useEffect(() => {
    if (!camera) return;
    setShooterKit(false);
    setWarranty(false);
    setAddedState(false);
    prevPriceRef.current = camera.price;
    setDisplayPrice(camera.price);
  }, [camera]);

  // Animated 450ms price count-up/down when options change
  useEffect(() => {
    if (!camera) return;
    const from = prevPriceRef.current || targetPrice;
    const to = targetPrice;
    if (from === to) {
      setDisplayPrice(to);
      return;
    }

    if (priceAnimRef.current !== null) {
      cancelAnimationFrame(priceAnimRef.current);
    }

    const start = performance.now();
    const duration = 450;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(from + (to - from) * eased);
      setDisplayPrice(val);
      if (t < 1) {
        priceAnimRef.current = requestAnimationFrame(tick);
      } else {
        prevPriceRef.current = to;
        priceAnimRef.current = null;
      }
    };

    priceAnimRef.current = requestAnimationFrame(tick);
    return () => {
      if (priceAnimRef.current !== null) {
        cancelAnimationFrame(priceAnimRef.current);
        priceAnimRef.current = null;
      }
    };
  }, [camera, targetPrice]);

  // Escape closes drawer
  useEffect(() => {
    if (!camera) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [camera, onClose]);

  const handlePlateMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = tiltWrapRef.current;
    if (!el) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    const rotY = nx * 12;
    const rotX = -ny * 10;
    el.style.transform = `perspective(760px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
  };

  const handlePlateLeave = () => {
    const el = tiltWrapRef.current;
    if (!el) return;
    el.style.transform = 'perspective(760px) rotateX(0deg) rotateY(0deg)';
  };

  const handleAddClick = () => {
    if (!camera || addedState) return;
    setAddedState(true);
    const sourceRect = plateImgRef.current
      ? plateImgRef.current.getBoundingClientRect()
      : null;
    onAddToCart({
      camera,
      shooterKit,
      warranty,
      totalPrice: targetPrice,
      sourceRect,
    });
  };

  const isOpen = Boolean(camera);
  const idxLabel = String(cameraIndex + 1).padStart(2, '0');
  const totLabel = String(totalCameras).padStart(2, '0');

  return (
    <>
      <div
        className={`ar-drawer-scrim${isOpen ? ' is-open' : ''}`}
        aria-hidden={!isOpen}
        onClick={onClose}
      />

      <aside
        className={`ar-drawer${isOpen ? ' is-open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={camera ? `${camera.name} details` : 'Camera details'}
        aria-hidden={!isOpen}
      >
        {camera && (
          <div className="ar-drawer-inner">
            <div className="ar-drawer-head ar-stagger" style={{ '--stagger': 0 } as React.CSSProperties}>
              <span className="ar-drawer-kicker">
                {idxLabel} / {totLabel} · {camera.type.toUpperCase()}
              </span>
              <button
                type="button"
                className="ar-drawer-close"
                aria-label="Close camera details"
                onClick={onClose}
              >
                ✕
              </button>
            </div>

            <div className="ar-drawer-scroll">
              <div
                className="ar-plate ar-stagger"
                style={{ '--stagger': 1 } as React.CSSProperties}
                onMouseMove={handlePlateMove}
                onMouseLeave={handlePlateLeave}
              >
                <div className="ar-plate-glow" aria-hidden="true" />
                <div ref={tiltWrapRef} className="ar-plate-tilt">
                  <img
                    ref={plateImgRef}
                    src={arImgUrl(camera.id, 700)}
                    alt={`${camera.name} top-down view`}
                    referrerPolicy="no-referrer"
                    style={{
                      transform: `scale(${Math.min(1.18, camera.scale)})`,
                    }}
                  />
                </div>
              </div>

              <div className="ar-drawer-body">
                <h2
                  className="ar-drawer-title ar-stagger"
                  style={{ '--stagger': 2 } as React.CSSProperties}
                >
                  {camera.name}
                </h2>
                <p
                  className="ar-drawer-desc ar-stagger"
                  style={{ '--stagger': 3 } as React.CSSProperties}
                >
                  {camera.description}
                </p>

                <div
                  className="ar-drawer-section ar-stagger"
                  style={{ '--stagger': 4 } as React.CSSProperties}
                >
                  <h3 className="ar-label">SPECS</h3>
                  <dl className="ar-specs-grid">
                    {camera.specs.map(([label, value]) => (
                      <div key={label} className="ar-spec-row">
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div
                  className="ar-drawer-section ar-stagger"
                  style={{ '--stagger': 5 } as React.CSSProperties}
                >
                  <h3 className="ar-label">CONDITION</h3>
                  <div className="ar-cond-chips">
                    {camera.condition.map((item) => (
                      <span key={item} className="ar-cond-chip">
                        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                          <path
                            d="M3.2 8.4L6.4 11.4L12.8 4.8"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        {item}
                      </span>
                    ))}
                  </div>
                </div>

                <div
                  className="ar-drawer-section ar-stagger"
                  style={{ '--stagger': 6 } as React.CSSProperties}
                >
                  <h3 className="ar-label">KIT</h3>
                  <div className="ar-kit-grid" role="radiogroup" aria-label="Kit options">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={!shooterKit}
                      className={`ar-kit-card${!shooterKit ? ' is-selected' : ''}`}
                      onClick={() => setShooterKit(false)}
                    >
                      <span className="ar-kit-name">Camera only</span>
                      <span className="ar-kit-meta">Serviced, with cap &amp; strap</span>
                      <span className="ar-kit-price">Included</span>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={shooterKit}
                      className={`ar-kit-card${shooterKit ? ' is-selected' : ''}`}
                      onClick={() => setShooterKit(true)}
                    >
                      <span className="ar-kit-name">Shooter kit</span>
                      <span className="ar-kit-meta">+ case, 3 rolls, cable</span>
                      <span className="ar-kit-price">+{formatEuro(kitAddOn)}</span>
                    </button>
                  </div>

                  <div className="ar-warranty-row">
                    <div className="ar-warranty-copy">
                      <span className="ar-warranty-title">
                        Extended warranty · 24 months
                      </span>
                      <span className="ar-warranty-sub">
                        Free re-calibration in year two · +{AR_WARRANTY_PRICE} €
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={warranty}
                      aria-label="Toggle 24-month extended warranty"
                      className={`ar-switch${warranty ? ' is-on' : ''}`}
                      onClick={() => setWarranty((w) => !w)}
                    >
                      <span className="ar-switch-thumb" />
                    </button>
                  </div>
                </div>

                <div
                  className="ar-drawer-section ar-stagger"
                  style={{ '--stagger': 7 } as React.CSSProperties}
                >
                  <h3 className="ar-label">SHOT ON THIS CAMERA</h3>
                  <div className="ar-prints-row">
                    {camera.shots.map((photoKey) => {
                      const meta = AR_PHOTO_META[photoKey];
                      return (
                        <button
                          key={photoKey}
                          type="button"
                          className="ar-film-print"
                          aria-label={`View sample photo: ${meta.alt}`}
                          onClick={() => onOpenLightbox(photoKey, camera.name)}
                        >
                          <div className="ar-film-print-frame">
                            <img
                              src={arImgUrl(AR_PHOTO_IDS[photoKey], 500)}
                              alt={meta.alt}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <span className="ar-film-edge">▸ {meta.frameCode}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="ar-drawer-footer">
              <button
                type="button"
                className={`ar-add-btn${addedState ? ' is-added' : ''}`}
                onClick={handleAddClick}
              >
                {addedState
                  ? 'ADDED TO CART ✓'
                  : `ADD TO CART · ${formatEuro(displayPrice)}`}
              </button>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
