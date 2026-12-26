'use client';

import { useState, useEffect, use } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GoogleMap, useJsApiLoader, Marker } from '@react-google-maps/api';
import Header from '@/components/Header';
import AuthModal from '@/components/AuthModal';
import { products } from '@/lib/products';
import { Product, CartItem } from '@/lib/types';
import { compressAndUploadImage } from '@/lib/upload-image';
import { generateInstallmentApplicationPdf } from '@/lib/installment-form-pdf';
import { calculateDeliveryFee } from '@/lib/delivery';

export default function ProductDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(null);
  const [selectedImage, setSelectedImage] = useState<string>('');
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsZoomOpen(false);
    };
    if (isZoomOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isZoomOpen]);
  const [quantity, setQuantity] = useState(1);
  const [showBuyModal, setShowBuyModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [pendingAction, setPendingAction] = useState<'cart' | 'buy' | null>(null);
  const [paymentMode, setPaymentMode] = useState('cod');
  const [gcashRefNo, setGcashRefNo] = useState('');
  const [gcashProofUrl, setGcashProofUrl] = useState('');
  const [uploadingGcashProof, setUploadingGcashProof] = useState(false);
  const [gcashSettings, setGcashSettings] = useState({
    gcashQrUrl: '/gcash-qr.svg',
    gcashAccountName: 'FrostTech Cooling Solutions Co.',
    gcashMobile: '0917-888-3767',
  });

  useEffect(() => {
    fetch('/api/payment-settings', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.gcashQrUrl) {
          setGcashSettings({
            gcashQrUrl: data.gcashQrUrl,
            gcashAccountName: data.gcashAccountName || 'FrostTech Cooling Solutions Co.',
            gcashMobile: data.gcashMobile || '0917-888-3767',
          });
        }
      })
      .catch(() => {});
  }, []);
  const [saveInfo, setSaveInfo] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState(1);
  const [checkoutForm, setCheckoutForm] = useState({
    contact: '',
    firstName: '',
    lastName: '',
    address: '',
    apartment: '',
    barangay: '',
    postalCode: '',
    city: '',
    region: 'Region X (Northern Mindanao)',
    lat: 8.4864,
    lng: 124.6521,
  });
  const [showMap, setShowMap] = useState(false);

  // Review state
  const [reviews, setReviews] = useState<any[]>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewHover, setReviewHover] = useState(0);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewTab, setReviewTab] = useState<'read' | 'write'>('read');
  const [selectedCondition, setSelectedCondition] = useState<string>('');
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const [isFavorited, setIsFavorited] = useState(false);

  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || ''
  });

  const resolvedParams = use(params);
  const { id } = resolvedParams;

  useEffect(() => {
    const p = products.find((p) => p.id === id || p.slug === id);
    if (p) {
      setProduct(p);
    }
    // Load saved info if exists
    const saved = localStorage.getItem('frostTechCheckoutInfo');
    if (saved) {
      try {
        setCheckoutForm(JSON.parse(saved));
      } catch { }
    }
    // Fetch reviews for this product
    fetch(`/api/reviews?productId=${id}`)
      .then(r => r.json())
      .then(data => { if (Array.isArray(data)) setReviews(data); })
      .catch(() => { });

    // Fetch product from DB
    fetch('/api/products')
      .then(r => r.json())
      .then((dbProducts: any[]) => {
        if (Array.isArray(dbProducts)) {
          setAllProducts(dbProducts);
        }
        const dbProd = dbProducts.find((dp: any) => dp.slug === id || dp.id === id);
        if (dbProd) {
          setProduct((prev: any) => {
            // Merge static data with DB data, or just use DB data if new
            const merged = prev ? { ...prev, ...dbProd } : dbProd;
            return merged;
          });
          if (dbProd.variants && dbProd.variants.length > 0) {
            setSelectedCondition(dbProd.variants[0].condition);
          }
          if (sessionStorage.getItem('isLoggedIn') === 'true') {
            fetch('/api/favorites')
              .then(r => (r.ok ? r.json() : []))
              .then((favs: any[]) => {
                if (Array.isArray(favs)) {
                  setIsFavorited(favs.some((f) => f.productId === dbProd.id));
                }
              })
              .catch(() => { });
          }
        }
      })
      .catch(() => { });
  }, [id]);

  const handleToggleFavorite = async () => {
    if (!product?.id) return;
    if (sessionStorage.getItem('isLoggedIn') !== 'true') {
      setShowAuthModal(true);
      return;
    }
    const next = !isFavorited;
    setIsFavorited(next);
    try {
      await fetch('/api/favorites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.id }),
      });
    } catch {
      setIsFavorited(!next);
    }
  };

  const handleSubmitReview = async () => {
    const userId = sessionStorage.getItem('userId');
    const userName = sessionStorage.getItem('userName');
    if (!userId || !userName) {
      alert('Please log in to submit a review.');
      return;
    }
    if (!reviewComment.trim()) {
      alert('Please write a comment.');
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: id,
          userId,
          userName,
          rating: reviewRating,
          comment: reviewComment.trim(),
        }),
      });
      if (res.ok) {
        const newReview = await res.json();
        setReviews(prev => [newReview, ...prev]);
        setReviewComment('');
        setReviewRating(5);
        setReviewTab('read');
        alert('Review submitted successfully!');
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to submit review.');
      }
    } catch {
      alert('Network error. Please try again.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const avgRating = reviews.length > 0 ? (reviews.reduce((sum: number, r: any) => sum + r.rating, 0) / reviews.length) : 0;

  if (!product) {
    return (
      <>
        <Header />
        <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '1rem' }}>
          <i className="fa-solid fa-box-open" style={{ fontSize: '3rem', color: 'var(--text-light)' }}></i>
          <h2 style={{ color: 'var(--text-dark)' }}>Product not found</h2>
          <Link href="/" className="btn">Back to Shop</Link>
        </div>
      </>
    );
  }

  const isCustomerAuth = () => {
    if (typeof window === 'undefined') return false;
    const loggedIn = sessionStorage.getItem('isLoggedIn') === 'true';
    const userId = sessionStorage.getItem('userId');
    const role = sessionStorage.getItem('userRole');
    const isCust = sessionStorage.getItem('isCustomer') === 'true' || role === 'CUSTOMER';
    return Boolean(loggedIn && userId && userId !== 'guest' && isCust);
  };

  const getProductStock = () => {
    if (!product) return 0;
    const vars = (product as any).variants;
    if (vars && vars.length > 0) {
      return vars.reduce((sum: number, v: any) => sum + (v.stock || 0), 0);
    }
    return typeof (product as any).stock === 'number' ? (product as any).stock : 10;
  };
  const isOutOfStock = getProductStock() <= 0;

  const handleAddToCart = async () => {
    if (isOutOfStock) {
      alert('This product is currently out of stock.');
      return;
    }
    // 1. Force registration if guest (not authenticated as customer)
    if (!isCustomerAuth()) {
      setPendingAction('cart');
      setShowAuthModal(true);
      return;
    }

    const userId = sessionStorage.getItem('userId');
    const productId = product.id || 'PROD-' + Date.now();
    const name = product.name;
    const price = product.price;
    const brand = product.brand || '';
    const image = product.image || '/hero-bg.png';

    // 1. Save to local storage for immediate UI access
    try {
      const cart: CartItem[] = JSON.parse(localStorage.getItem('frostTechCart') || '[]');
      const existing = cart.find((i: any) => i.productId === productId || (i.name === name && i.brand === brand));
      if (existing) {
        existing.quantity += quantity;
      } else {
        cart.push({
          id: Date.now(),
          productId,
          name,
          brand,
          price,
          quantity,
          image,
          addedAt: Date.now(),
        });
      }
      localStorage.setItem('frostTechCart', JSON.stringify(cart));
      window.dispatchEvent(new Event('storage'));
    } catch (e) {
      console.error('Error saving to local storage:', e);
    }

    // 2. If logged in, also sync to database & reduce inventory stock
    if (userId) {
      try {
        await fetch('/api/cart', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            productId,
            name,
            brand,
            price,
            image,
            quantity,
          }),
        });
      } catch (err) {
        console.error('Failed to sync cart to API:', err);
      }
    }

    alert('Added to Cart!');
  };

  const handleBuyNow = () => {
    if (isOutOfStock) {
      alert('This product is currently out of stock.');
      return;
    }
    if (!isCustomerAuth()) {
      setPendingAction('buy');
      setShowAuthModal(true);
      return;
    }
    setCheckoutStep(1);
    setShowBuyModal(true);
  };

  const updateForm = (field: string, value: string) => {
    setCheckoutForm(prev => ({ ...prev, [field]: value }));
  };

  const handleNextStep = () => {
    if (checkoutStep === 1) {
      if (!checkoutForm.contact) { alert('Please enter your email or phone number.'); return; }
      setCheckoutStep(2);
    } else if (checkoutStep === 2) {
      if (!checkoutForm.firstName || !checkoutForm.lastName || !checkoutForm.address || !checkoutForm.barangay || !checkoutForm.city || !checkoutForm.region) {
        alert('Please fill in all required address fields.'); return;
      }
      if (saveInfo) {
        localStorage.setItem('frostTechCheckoutInfo', JSON.stringify(checkoutForm));
      }
      setCheckoutStep(3);
    }
  };

  const confirmPurchase = async () => {
    if (paymentMode === 'gcash' && !gcashRefNo.trim() && !gcashProofUrl) {
      alert('Please enter your GCash Reference Number or upload a payment proof image.');
      return;
    }

    const userId = sessionStorage.getItem('userId');
    const userName = sessionStorage.getItem('userName') || `${checkoutForm.firstName} ${checkoutForm.lastName}`;
    const paymentLabels: Record<string, string> = { gcash: 'GCash', bank: 'Bank Transfer', cod: 'Cash on Arrival', installment: 'Installment' };
    const fullAddress = `${checkoutForm.address}, ${checkoutForm.barangay}, ${checkoutForm.city}, ${checkoutForm.region} | COORDS:${checkoutForm.lat},${checkoutForm.lng}`;

    try {
      let res;
      if (paymentMode === 'installment') {
        res = await fetch('/api/installments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            appId: 'APP-' + Math.floor(1000 + Math.random() * 9000),
            userId: userId || 'guest',
            name: userName,
            location: fullAddress,
            item: `${product!.brand} ${product!.name} (x${quantity})`,
            term: 6, // default or placeholder since it's applied in-store
            employer: 'To be provided in-store',
            income: 'To be provided in-store',
            idType: 'To be provided in-store',
            status: 'PENDING',
            date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          }),
        });
      } else {
        res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderNo: 'ORD-' + Math.floor(1000 + Math.random() * 9000),
            userId: userId || 'guest',
            name: userName,
            location: fullAddress,
            item: `${product!.brand} ${product!.name} (x${quantity})`,
            payment:
              paymentMode === 'gcash' && gcashRefNo.trim()
                ? `GCash (Ref: ${gcashRefNo.trim()})`
                : paymentLabels[paymentMode] || paymentMode,
            downpaymentProof: paymentMode === 'gcash' && gcashProofUrl ? gcashProofUrl : undefined,
            hasDownpayment: paymentMode === 'gcash' ? Boolean(gcashProofUrl || gcashRefNo.trim()) : false,
            status: 'Processing',
            date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          }),
        });
      }

      if (!res.ok) throw new Error('Failed to submit');

      setShowBuyModal(false);
      const buyDeliveryFee = calculateDeliveryFee({
        address: `${checkoutForm.address} ${checkoutForm.barangay}`,
        city: checkoutForm.city,
        coords: checkoutForm.lat && checkoutForm.lng ? { lat: checkoutForm.lat, lng: checkoutForm.lng } : null,
      }).fee;
      alert(paymentMode === 'installment'
        ? `Thank you! Your installment application has been submitted.\nPlease visit our store to complete the requirements.`
        : `Thank you! Your order has been placed.\nPayment: ${paymentLabels[paymentMode]}\nTotal: ₱${((product?.price || 0) * quantity + buyDeliveryFee).toLocaleString()}`);
      router.push('/');
    } catch (err) {
      console.error('Submission failed:', err);
      alert('Something went wrong. Please try again.');
    }
  };

  const renderStars = (rating: number) => {
    const stars = [];
    const fullStars = Math.floor(rating);
    const hasHalf = rating % 1 >= 0.5;
    for (let i = 0; i < fullStars; i++) {
      stars.push(<i key={`full-${i}`} className="fa-solid fa-star" style={{ color: 'var(--secondary)' }}></i>);
    }
    if (hasHalf) {
      stars.push(<i key="half" className="fa-solid fa-star-half-stroke" style={{ color: 'var(--secondary)' }}></i>);
    }
    return stars;
  };

  return (
    <>
      <Header />

      {/* Breadcrumb Navigation Bar */}
      <div className="product-breadcrumb-bar">
        <div className="breadcrumb-inner">
          <button
            onClick={() => router.back()}
            className="breadcrumb-back-btn"
          >
            <i className="fa-solid fa-arrow-left"></i>
            <span>Back</span>
          </button>
          <div className="breadcrumb-divider"></div>
          <nav className="breadcrumb-trail">
            <Link href="/" className="breadcrumb-link">
              <i className="fa-solid fa-house"></i> Home
            </Link>
            <i className="fa-solid fa-chevron-right breadcrumb-separator"></i>
            <Link href="/#products" className="breadcrumb-link">Shop</Link>
            <i className="fa-solid fa-chevron-right breadcrumb-separator"></i>
            <span className="breadcrumb-current">{product.brand} {product.name}</span>
          </nav>
        </div>
      </div>

      {/* Product Details Card */}
      <section className="section-container">
        <div className="product-details-wrapper" style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)',
          padding: '2rem',
          gap: '3rem',
          boxShadow: 'var(--shadow-md)',
        }}>

          {/* Left: Product Image */}
          <div>
            <div
              onClick={() => { setIsZoomOpen(true); setZoomScale(1); }}
              title="Click to Zoom Image"
              style={{
                background: 'var(--media-bg, rgba(255,255,255,0.03))',
                borderRadius: 'var(--radius-lg, 16px)',
                padding: '1.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                width: '100%',
                height: '420px',
                cursor: 'zoom-in',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                overflow: 'hidden',
                transition: 'border 0.2s, box-shadow 0.2s',
              }}
            >
              <img
                src={selectedImage || product.image}
                alt={product.name}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  transition: 'transform 0.3s ease',
                }}
              />
              {product.badge && (
                <span style={{
                  position: 'absolute',
                  top: '16px',
                  left: '16px',
                  background: 'var(--accent-red)',
                  color: 'white',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '5px 12px',
                  borderRadius: '6px',
                  boxShadow: '0 4px 10px rgba(255,107,87,0.35)',
                }}>
                  {product.badge}
                </span>
              )}
              {/* Click to Zoom Pill */}
              <div
                style={{
                  position: 'absolute',
                  bottom: '14px',
                  right: '14px',
                  background: 'rgba(15, 23, 42, 0.8)',
                  backdropFilter: 'blur(6px)',
                  color: 'white',
                  padding: '6px 12px',
                  borderRadius: '20px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  pointerEvents: 'none',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
                }}
              >
                <i className="fa-solid fa-magnifying-glass-plus" style={{ color: '#38bdf8' }}></i>
                Click to Zoom
              </div>
            </div>

            {/* Multiple Images Thumbnail Gallery */}
            {(() => {
              const galleryImages = (product.images && product.images.length > 0)
                ? product.images
                : [product.image].filter(Boolean);
              if (galleryImages.length <= 1) return null;
              const currentImg = selectedImage || product.image;
              return (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', marginTop: '14px' }}>
                  {galleryImages.map((imgSrc: string, idx: number) => (
                    <div
                      key={idx}
                      onClick={() => setSelectedImage(imgSrc)}
                      style={{
                        height: '75px',
                        borderRadius: '8px',
                        overflow: 'hidden',
                        cursor: 'pointer',
                        border: currentImg === imgSrc ? '2.5px solid var(--primary, #0284c7)' : '1px solid #cbd5e1',
                        background: 'rgba(255,255,255,0.05)',
                        transition: 'border 0.2s, transform 0.2s',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '4px',
                      }}
                    >
                      <img src={imgSrc} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Right: Product Info */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ color: 'var(--primary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
              {product.brand}
            </span>
            <h1 style={{ fontSize: '1.8rem', fontWeight: 800, marginBottom: '1rem', lineHeight: 1.3, fontFamily: 'var(--font-display)' }}>
              {product.name}
            </h1>

            {/* Ratings */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.9rem' }}>
                {renderStars(product.rating)}
                <span style={{ fontWeight: 700, marginLeft: '6px' }}>{product.rating}</span>
              </div>
              <span style={{ color: 'var(--text-light)', fontSize: '0.85rem', borderLeft: '1px solid var(--border-color)', paddingLeft: '1rem' }}>
                {product.sold} Ratings
              </span>
              <span style={{ color: 'var(--text-light)', fontSize: '0.85rem', borderLeft: '1px solid var(--border-color)', paddingLeft: '1rem' }}>
                120 Answered Questions
              </span>
            </div>

            {/* Price Box */}
            <div style={{
              background: 'rgba(255,255,255,0.03)',
              padding: '1.5rem',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-color)',
              marginBottom: '1.5rem',
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '1rem', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--accent-red)', fontFamily: 'var(--font-display)' }}>
                  ₱{product.price.toLocaleString()}
                </span>
                {product.originalPrice && (
                  <span style={{ color: 'var(--text-light)', textDecoration: 'line-through', fontSize: '1.1rem', marginBottom: '4px' }}>
                    ₱{product.originalPrice.toLocaleString()}
                  </span>
                )}
              </div>
              {product.originalPrice && (
                <span style={{
                  background: 'var(--secondary)',
                  color: 'var(--bg-main)',
                  padding: '3px 10px',
                  borderRadius: '4px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                }}>
                  SAVE ₱{(product.originalPrice - product.price).toLocaleString()}
                </span>
              )}
              {(() => {
                const stock = (product as any).variants?.[0]?.stock ?? (product as any).stock ?? 10;
                return stock > 0 ? (
                  <span style={{
                    background: 'rgba(16, 185, 129, 0.12)',
                    color: '#059669',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    padding: '3px 10px',
                    borderRadius: '4px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}>
                    <i className="fa-solid fa-circle-check" style={{ fontSize: '0.7rem' }}></i>
                    {stock} in stock
                  </span>
                ) : (
                  <span style={{
                    background: 'rgba(239, 68, 68, 0.12)',
                    color: '#dc2626',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    padding: '3px 10px',
                    borderRadius: '4px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}>
                    <i className="fa-solid fa-circle-xmark" style={{ fontSize: '0.7rem' }}></i>
                    Out of stock
                  </span>
                );
              })()}
            </div>

            {/* Trust badges */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <i className="fa-solid fa-shield-halved" style={{ color: 'var(--primary)', marginTop: '2px' }}></i>
                <div>
                  <p style={{ fontWeight: 600, fontSize: '0.9rem' }}>10 Year Warranty</p>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>On compressor</p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <i className="fa-solid fa-truck" style={{ color: 'var(--primary)', marginTop: '2px' }}></i>
                <div>
                  <p style={{ fontWeight: 600, fontSize: '0.9rem' }}>Free Delivery</p>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>Within Metro Manila</p>
                </div>
              </div>
            </div>

            {/* Specs */}
            <div style={{ marginBottom: '1.5rem', flex: 1 }}>
              <h3 style={{ fontWeight: 700, marginBottom: '0.8rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border-color)' }}>Key Specifications</h3>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {product.specs?.map((spec, index) => (
                  <li key={index} style={{ fontSize: '0.9rem', color: 'var(--text-light)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.5rem' }}>
                    <i className="fa-solid fa-check" style={{ color: 'var(--primary)', fontSize: '0.75rem' }}></i>
                    {spec}
                  </li>
                ))}
              </ul>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-light)', marginTop: '1rem', lineHeight: 1.6 }}>
                {product.description}
              </p>
            </div>

            {/* Customer Reviews */}
            <div style={{ marginBottom: '1.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <h3 style={{ fontWeight: 700, marginBottom: '0.3rem' }}>
                    <i className="fa-solid fa-comments" style={{ color: 'var(--primary)', marginRight: '8px' }}></i>
                    Customer Reviews
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                    <span style={{ fontWeight: 700 }}>{reviews.length > 0 ? avgRating.toFixed(1) : '—'}</span>
                    <span style={{ color: '#f59e0b', letterSpacing: '1px' }}>
                      {'★'.repeat(Math.round(avgRating))}{'☆'.repeat(5 - Math.round(avgRating))}
                    </span>
                    <span style={{ color: 'var(--text-light)' }}>({reviews.length})</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button
                    className={`btn ${reviewTab === 'read' ? '' : 'btn-secondary'}`}
                    style={{ padding: '0.35rem 0.8rem', fontSize: '0.78rem' }}
                    onClick={() => setReviewTab('read')}
                  >
                    <i className="fa-solid fa-book-open" style={{ marginRight: '4px' }}></i>Read
                  </button>
                  <button
                    className={`btn ${reviewTab === 'write' ? '' : 'btn-secondary'}`}
                    style={{ padding: '0.35rem 0.8rem', fontSize: '0.78rem' }}
                    onClick={() => setReviewTab('write')}
                  >
                    <i className="fa-solid fa-pen" style={{ marginRight: '4px' }}></i>Write
                  </button>
                </div>
              </div>

              {/* Write Review */}
              {reviewTab === 'write' && (
                <div style={{
                  background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1rem',
                }}>
                  <div style={{ marginBottom: '0.75rem' }}>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem', color: 'var(--text-light)' }}>Your Rating</label>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      {[1, 2, 3, 4, 5].map(star => (
                        <button
                          key={star}
                          type="button"
                          onMouseEnter={() => setReviewHover(star)}
                          onMouseLeave={() => setReviewHover(0)}
                          onClick={() => setReviewRating(star)}
                          style={{
                            background: 'none', border: 'none', cursor: 'pointer',
                            fontSize: '1.4rem', transition: 'transform 0.15s',
                            color: (reviewHover || reviewRating) >= star ? '#f59e0b' : 'rgba(255,255,255,0.15)',
                            transform: (reviewHover || reviewRating) >= star ? 'scale(1.1)' : 'scale(1)',
                          }}
                        >
                          ★
                        </button>
                      ))}
                      <span style={{ marginLeft: '6px', fontSize: '0.8rem', color: 'var(--text-light)', alignSelf: 'center' }}>
                        {reviewRating === 5 ? 'Excellent!' : reviewRating === 4 ? 'Great!' : reviewRating === 3 ? 'Good' : reviewRating === 2 ? 'Fair' : 'Poor'}
                      </span>
                    </div>
                  </div>
                  <textarea
                    placeholder="Tell other customers about your experience..."
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    rows={3}
                    style={{
                      width: '100%', padding: '0.7rem', borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.03)',
                      fontSize: '0.88rem', fontFamily: 'inherit', color: 'var(--text-dark)',
                      outline: 'none', resize: 'vertical', marginBottom: '0.75rem',
                    }}
                  />
                  <button
                    className="btn"
                    style={{ padding: '0.5rem 1.2rem', fontSize: '0.85rem' }}
                    onClick={handleSubmitReview}
                    disabled={submittingReview}
                  >
                    <i className="fa-solid fa-paper-plane" style={{ marginRight: '5px' }}></i>
                    {submittingReview ? 'Submitting...' : 'Submit Review'}
                  </button>
                </div>
              )}

              {/* Reviews List */}
              {reviewTab === 'read' && (
                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  {reviews.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-light)', fontSize: '0.88rem' }}>
                      <i className="fa-regular fa-comment-dots" style={{ fontSize: '1.8rem', marginBottom: '0.5rem', display: 'block', opacity: 0.5 }}></i>
                      No reviews yet. Be the first!
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {reviews.map((review: any) => (
                        <div key={review.id} style={{
                          padding: '0.8rem', borderRadius: 'var(--radius-md)',
                          background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)',
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.4rem', flexWrap: 'wrap', gap: '0.3rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <div style={{
                                width: '30px', height: '30px', borderRadius: '50%',
                                background: 'var(--primary-grad)', display: 'flex',
                                alignItems: 'center', justifyContent: 'center',
                                color: 'white', fontWeight: 700, fontSize: '0.7rem', flexShrink: 0,
                              }}>
                                {review.userName?.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)}
                              </div>
                              <div>
                                <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{review.userName}</div>
                                <div style={{ color: '#f59e0b', fontSize: '0.75rem', letterSpacing: '1px' }}>
                                  {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
                                </div>
                              </div>
                            </div>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-light)' }}>
                              {new Date(review.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                            </span>
                          </div>
                          <p style={{ fontSize: '0.85rem', lineHeight: 1.5, color: 'var(--text-dark)', margin: 0 }}>
                            {review.comment}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: '1rem', marginTop: 'auto' }}>
              {/* Quantity */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                overflow: 'hidden',
              }}>
                <button
                  style={{ padding: '0.75rem 1rem', background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer', fontSize: '1.1rem' }}
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                >
                  −
                </button>
                <span style={{ width: '40px', textAlign: 'center', fontWeight: 600, fontSize: '1rem' }}>{quantity}</span>
                <button
                  style={{ padding: '0.75rem 1rem', background: 'transparent', border: 'none', color: 'var(--text-light)', cursor: 'pointer', fontSize: '1.1rem' }}
                  onClick={() => setQuantity(quantity + 1)}
                >
                  +
                </button>
              </div>

              <button
                className="btn btn-buy"
                disabled={isOutOfStock}
                style={{
                  flex: 1,
                  padding: '0.75rem',
                  ...(isOutOfStock ? { background: '#cbd5e1', color: '#475569', borderColor: '#cbd5e1', cursor: 'not-allowed' } : {}),
                }}
                onClick={handleAddToCart}
              >
                <i className={isOutOfStock ? 'fa-solid fa-ban' : 'fa-solid fa-cart-plus'} style={{ marginRight: '6px' }}></i>
                {isOutOfStock ? 'Out of Stock' : 'Add to Cart'}
              </button>
              <button
                className="btn"
                disabled={isOutOfStock}
                style={{
                  flex: 1,
                  padding: '0.75rem',
                  background: isOutOfStock ? '#cbd5e1' : 'var(--accent-red)',
                  color: isOutOfStock ? '#475569' : undefined,
                  cursor: isOutOfStock ? 'not-allowed' : undefined,
                }}
                onClick={handleBuyNow}
              >
                {isOutOfStock ? 'Unavailable' : 'Buy Now'}
              </button>
              <button
                type="button"
                onClick={handleToggleFavorite}
                title={isFavorited ? 'Remove from Favorites' : 'Save to Favorites'}
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  border: isFavorited ? '1.5px solid #e11d48' : '1.5px solid var(--border-color)',
                  background: isFavorited ? '#fff1f2' : 'transparent',
                  color: isFavorited ? '#e11d48' : 'var(--text-light)',
                  cursor: 'pointer',
                  fontSize: '1.1rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <i className={isFavorited ? 'fa-solid fa-heart' : 'fa-regular fa-heart'}></i>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Similar In-Stock Items */}
      {(() => {
        const similarItems = allProducts
          .filter((cand) => {
            if (!product || cand.id === product.id) return false;
            const stock = (cand.variants || []).reduce((s: number, v: any) => s + (v.stock || 0), 0);
            if (stock <= 0) return false;
            return (
              cand.category === product.category ||
              ((product as any).horsepower && cand.horsepower === (product as any).horsepower) ||
              cand.brand === product.brand
            );
          })
          .slice(0, 4);
        if (similarItems.length === 0) return null;
        return (
          <section className="sub-container" style={{ marginBottom: '2.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-dark)' }}>
                <i className="fa-solid fa-wand-magic-sparkles" style={{ color: 'var(--primary)', marginRight: '8px' }}></i>
                Similar In-Stock Items
              </h3>
              <Link href="/" style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: 600 }}>
                Browse All &rarr;
              </Link>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '1rem' }}>
              {similarItems.map((sim) => (
                <Link
                  key={sim.id}
                  href={`/product/${sim.slug || sim.id}`}
                  style={{
                    display: 'block',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '14px',
                    padding: '0.9rem',
                    textDecoration: 'none',
                    color: 'inherit',
                  }}
                >
                  <img
                    src={sim.image}
                    alt={sim.name}
                    style={{ width: '100%', height: '130px', objectFit: 'contain', borderRadius: '8px', background: '#f8fafc', marginBottom: '0.65rem' }}
                  />
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase' }}>{sim.brand}</div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-dark)', margin: '2px 0 6px' }}>{sim.name}</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0284c7' }}>₱{Number(sim.price).toLocaleString()}</div>
                </Link>
              ))}
            </div>
          </section>
        );
      })()}


      {/* Buy Modal - Multi-Step Checkout */}
      {showBuyModal && (
        <div className="modal-overlay show" onClick={(e) => { if (e.target === e.currentTarget) setShowBuyModal(false); }}>
          <div className="responsive-modal" style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-lg)',
            padding: '2rem',
            maxWidth: '560px',
            width: '94%',
            maxHeight: '90vh',
            overflowY: 'auto',
            position: 'relative',
            boxShadow: 'var(--shadow-lg)',
          }}>
            {/* Close Button */}
            <button onClick={() => setShowBuyModal(false)} style={{
              position: 'absolute', top: '1rem', right: '1rem',
              background: 'transparent', border: 'none', color: 'var(--text-light)',
              cursor: 'pointer', fontSize: '1.3rem',
            }}>
              <i className="fa-solid fa-times"></i>
            </button>

            {/* Step Indicator */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.5rem' }}>
              {[1, 2, 3].map(step => (
                <div key={step} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <div style={{
                    width: '32px', height: '32px', borderRadius: '50%',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '0.85rem', fontWeight: 700,
                    background: checkoutStep >= step ? 'var(--primary)' : 'rgba(255,255,255,0.06)',
                    color: checkoutStep >= step ? 'white' : 'var(--text-light)',
                    border: `2px solid ${checkoutStep >= step ? 'var(--primary)' : 'var(--border-color)'}`,
                    transition: 'all 0.3s',
                  }}>
                    {checkoutStep > step ? <i className="fa-solid fa-check" style={{ fontSize: '0.7rem' }}></i> : step}
                  </div>
                  {step < 3 && <div style={{ width: '40px', height: '2px', background: checkoutStep > step ? 'var(--primary)' : 'var(--border-color)', transition: 'all 0.3s' }}></div>}
                </div>
              ))}
              <span style={{ marginLeft: '0.5rem', fontSize: '0.85rem', color: 'var(--text-light)' }}>
                {checkoutStep === 1 && 'Contact'}{checkoutStep === 2 && 'Delivery'}{checkoutStep === 3 && 'Payment'}
              </span>
            </div>

            {/* Order Summary Bar */}
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '0.8rem 1rem', borderRadius: 'var(--radius-md)',
              background: 'rgba(0,155,213,0.06)', border: '1px solid rgba(0,155,213,0.15)',
              marginBottom: '1.5rem', fontSize: '0.9rem',
            }}>
              <span style={{ color: 'var(--text-light)' }}>{product.name} × {quantity}</span>
              <span style={{ fontWeight: 700, color: 'var(--accent-red)' }}>₱{(product.price * quantity).toLocaleString()}</span>
            </div>

            {/* Step 1: Contact */}
            {checkoutStep === 1 && (
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.3rem', fontFamily: 'var(--font-display)' }}>
                  <i className="fa-solid fa-address-book" style={{ color: 'var(--primary)', marginRight: '8px' }}></i>Contact Information
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-light)', marginBottom: '1.2rem' }}>We&apos;ll use this to send you order updates.</p>
                <input
                  type="text"
                  placeholder="Email or mobile phone number"
                  value={checkoutForm.contact}
                  onChange={(e) => updateForm('contact', e.target.value)}
                  style={{
                    width: '100%', padding: '0.85rem 1rem', borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.03)',
                    fontSize: '0.95rem', fontFamily: 'inherit', color: 'var(--text-dark)',
                    outline: 'none', transition: 'border 0.2s',
                  }}
                />
                <button className="btn" style={{ width: '100%', padding: '0.85rem', marginTop: '1.5rem' }} onClick={handleNextStep}>
                  Continue to Delivery <i className="fa-solid fa-arrow-right" style={{ marginLeft: '6px' }}></i>
                </button>
              </div>
            )}

            {/* Step 2: Delivery Address */}
            {checkoutStep === 2 && (
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.3rem', fontFamily: 'var(--font-display)' }}>
                  <i className="fa-solid fa-truck" style={{ color: 'var(--primary)', marginRight: '8px' }}></i>Delivery Address
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-light)', marginBottom: '1.2rem' }}>Where should we deliver your order?</p>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <input type="text" placeholder="First name *" value={checkoutForm.firstName} onChange={(e) => updateForm('firstName', e.target.value)}
                    style={{ width: '100%', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.03)', fontSize: '0.9rem', fontFamily: 'inherit', color: 'var(--text-dark)' }} />
                  <input type="text" placeholder="Last name *" value={checkoutForm.lastName} onChange={(e) => updateForm('lastName', e.target.value)}
                    style={{ width: '100%', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.03)', fontSize: '0.9rem', fontFamily: 'inherit', color: 'var(--text-dark)' }} />
                </div>

                <input type="text" placeholder="Address *" value={checkoutForm.address} onChange={(e) => updateForm('address', e.target.value)}
                  style={{ width: '100%', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.03)', fontSize: '0.9rem', fontFamily: 'inherit', color: 'var(--text-dark)', marginTop: '0.75rem' }} />

                <input type="text" placeholder="Apartment, suite, etc. (optional)" value={checkoutForm.apartment} onChange={(e) => updateForm('apartment', e.target.value)}
                  style={{ width: '100%', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.03)', fontSize: '0.9rem', fontFamily: 'inherit', color: 'var(--text-dark)', marginTop: '0.75rem' }} />

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '0.75rem' }}>
                  <input type="text" placeholder="Barangay *" value={checkoutForm.barangay} onChange={(e) => updateForm('barangay', e.target.value)}
                    style={{ width: '100%', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.03)', fontSize: '0.9rem', fontFamily: 'inherit', color: 'var(--text-dark)' }} />
                  <input type="text" placeholder="Postal code" value={checkoutForm.postalCode} onChange={(e) => updateForm('postalCode', e.target.value)}
                    style={{ width: '100%', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.03)', fontSize: '0.9rem', fontFamily: 'inherit', color: 'var(--text-dark)' }} />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '0.75rem' }}>
                  <input type="text" placeholder="City *" value={checkoutForm.city} onChange={(e) => updateForm('city', e.target.value)}
                    style={{ width: '100%', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.03)', fontSize: '0.9rem', fontFamily: 'inherit', color: 'var(--text-dark)' }} />
                  <input type="text" placeholder="Region *" value={checkoutForm.region} onChange={(e) => updateForm('region', e.target.value)}
                    style={{ width: '100%', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.03)', fontSize: '0.9rem', fontFamily: 'inherit', color: 'var(--text-dark)' }} />
                </div>

                <div style={{ marginTop: '1rem' }}>
                  <button onClick={() => setShowMap(!showMap)} style={{ background: 'transparent', border: '1px solid var(--primary)', color: 'var(--primary)', padding: '0.6rem 1rem', borderRadius: 'var(--radius-md)', fontSize: '0.88rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <i className="fa-solid fa-map-location-dot"></i>
                    {showMap ? 'Hide Map' : 'Pinpoint on Google Maps'}
                  </button>
                  {showMap && isLoaded && (
                    <div style={{ width: '100%', height: '250px', marginTop: '1rem', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
                      <GoogleMap
                        mapContainerStyle={{ width: '100%', height: '100%' }}
                        center={{ lat: Number(checkoutForm.lat) || 8.4864, lng: Number(checkoutForm.lng) || 124.6521 }}
                        zoom={13}
                        options={{
                          restriction: {
                            latLngBounds: { north: 9.45, south: 7.35, east: 125.45, west: 123.35 },
                            strictBounds: true,
                          },
                          minZoom: 9,
                        }}
                        onClick={(e) => {
                          if (e.latLng) {
                            const lat = e.latLng.lat();
                            const lng = e.latLng.lng();
                            if (lat >= 7.35 && lat <= 9.45 && lng >= 123.35 && lng <= 125.45) {
                              updateForm('lat', lat.toString());
                              updateForm('lng', lng.toString());
                            } else {
                              alert('Please select a location within Region 10 (Northern Mindanao).');
                            }
                          }
                        }}
                      >
                        <Marker position={{ lat: Number(checkoutForm.lat), lng: Number(checkoutForm.lng) }} draggable={true} onDragEnd={(e) => {
                          if (e.latLng) {
                            const lat = e.latLng.lat();
                            const lng = e.latLng.lng();
                            if (lat >= 7.35 && lat <= 9.45 && lng >= 123.35 && lng <= 125.45) {
                              updateForm('lat', lat.toString());
                              updateForm('lng', lng.toString());
                            } else {
                              alert('Please drag the pin within Region 10 (Northern Mindanao).');
                            }
                          }
                        }} />
                      </GoogleMap>
                    </div>
                  )}
                </div>

                {/* Save Info Checkbox */}
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '1rem', cursor: 'pointer', fontSize: '0.88rem', color: 'var(--text-light)' }}>
                  <input type="checkbox" checked={saveInfo} onChange={() => setSaveInfo(!saveInfo)}
                    style={{ accentColor: 'var(--primary)', width: '16px', height: '16px' }} />
                  <i className="fa-solid fa-bookmark" style={{ color: 'var(--primary)', fontSize: '0.8rem' }}></i>
                  Save this information for next time
                </label>

                <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.5rem' }}>
                  <button className="btn btn-secondary" style={{ flex: 1, padding: '0.8rem' }} onClick={() => setCheckoutStep(1)}>
                    <i className="fa-solid fa-arrow-left" style={{ marginRight: '6px' }}></i> Back
                  </button>
                  <button className="btn" style={{ flex: 2, padding: '0.8rem' }} onClick={handleNextStep}>
                    Continue to Payment <i className="fa-solid fa-arrow-right" style={{ marginLeft: '6px' }}></i>
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: Payment Method */}
            {checkoutStep === 3 && (
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.3rem', fontFamily: 'var(--font-display)' }}>
                  <i className="fa-solid fa-credit-card" style={{ color: 'var(--primary)', marginRight: '8px' }}></i>Payment Method
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-light)', marginBottom: '1.2rem' }}>Choose how you&apos;d like to pay.</p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', marginBottom: '1.5rem' }}>
                  {[
                    { id: 'gcash', label: 'GCash', icon: 'fa-solid fa-mobile-screen-button', desc: 'Pay via GCash e-wallet' },
                    { id: 'bank', label: 'Bank Transfer', icon: 'fa-solid fa-building-columns', desc: 'Direct bank deposit or transfer' },
                    { id: 'cod', label: 'Cash on Arrival', icon: 'fa-solid fa-money-bill-wave', desc: 'Pay when your order arrives' },
                    { id: 'installment', label: 'Installment', icon: 'fa-solid fa-file-invoice-dollar', desc: 'Apply for monthly installment plan' },
                  ].map(method => (
                    <div
                      key={method.id}
                      onClick={() => setPaymentMode(method.id)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '1rem',
                        padding: '1rem 1.2rem',
                        border: `2px solid ${paymentMode === method.id ? 'var(--primary)' : 'var(--border-color)'}`,
                        borderRadius: 'var(--radius-md)', cursor: 'pointer',
                        background: paymentMode === method.id ? 'rgba(0,155,213,0.08)' : 'transparent',
                        transition: 'all 0.2s',
                      }}
                    >
                      <div style={{
                        width: '20px', height: '20px', borderRadius: '50%',
                        border: `2px solid ${paymentMode === method.id ? 'var(--primary)' : 'var(--border-color)'}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        flexShrink: 0,
                      }}>
                        {paymentMode === method.id && <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--primary)' }}></div>}
                      </div>
                      <i className={method.icon} style={{ color: paymentMode === method.id ? 'var(--primary)' : 'var(--text-light)', fontSize: '1.2rem', width: '24px', textAlign: 'center' }}></i>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{method.label}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', marginTop: '2px' }}>{method.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* GCash QR Code, Reference Number & Proof Upload */}
                {paymentMode === 'gcash' && (
                  <div style={{
                    padding: '1rem 1.15rem',
                    borderRadius: 'var(--radius-md)',
                    background: '#eff6ff',
                    border: '1.5px solid #93c5fd',
                    marginBottom: '1.25rem',
                  }}>
                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
                      <img
                        src={gcashSettings.gcashQrUrl}
                        alt="FrostTech GCash QR Code"
                        style={{
                          width: '130px',
                          height: '130px',
                          borderRadius: '10px',
                          border: '1px solid #bfdbfe',
                          background: '#ffffff',
                          padding: '6px',
                          objectFit: 'contain',
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ flex: '1 1 200px' }}>
                        <div style={{ fontWeight: 800, color: '#1e3a8a', fontSize: '0.92rem', marginBottom: '4px' }}>
                          <i className="fa-solid fa-qrcode" style={{ marginRight: '6px' }}></i>
                          Scan to Pay via GCash
                        </div>
                        <p style={{ margin: '0 0 4px', fontSize: '0.78rem', color: '#334155', lineHeight: 1.4 }}>
                          <strong>{gcashSettings.gcashAccountName}</strong> &bull; {gcashSettings.gcashMobile}
                        </p>
                        <p style={{ margin: '0 0 6px', fontSize: '0.78rem', color: '#334155', lineHeight: 1.45 }}>
                          Amount to Pay: <strong style={{ color: '#052e80' }}>₱{(product.price * quantity).toLocaleString()}</strong>
                        </p>
                        <p style={{ margin: 0, fontSize: '0.75rem', color: '#475569', lineHeight: 1.4 }}>
                          After scanning and paying, enter your <strong>GCash Reference Number</strong> or upload a <strong>Screenshot Proof</strong> below.
                        </p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#1e293b', marginBottom: '4px' }}>
                          GCash Reference Number (or upload proof image below)
                        </label>
                        <input
                          type="text"
                          value={gcashRefNo}
                          onChange={(e) => setGcashRefNo(e.target.value)}
                          placeholder="e.g. 9012 3456 7890"
                          style={{
                            width: '100%',
                            padding: '0.55rem 0.75rem',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            fontSize: '0.85rem',
                            background: '#ffffff',
                            color: '#0f172a',
                          }}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#1e293b', marginBottom: '4px' }}>
                          Upload GCash Payment Proof (Image)
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <label style={{
                            padding: '0.5rem 0.9rem',
                            borderRadius: '8px',
                            border: '1.5px dashed #3b82f6',
                            background: '#ffffff',
                            color: '#1d4ed8',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            cursor: uploadingGcashProof ? 'wait' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                          }}>
                            <i className={`fa-solid ${uploadingGcashProof ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`}></i>
                            {uploadingGcashProof ? 'Uploading...' : gcashProofUrl ? 'Change Proof Image' : 'Upload Payment Screenshot'}
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingGcashProof}
                              style={{ display: 'none' }}
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                setUploadingGcashProof(true);
                                try {
                                  const url = await compressAndUploadImage(file, 'downpayments');
                                  setGcashProofUrl(url);
                                } catch (err: any) {
                                  alert(err?.message || 'Failed to upload proof image.');
                                } finally {
                                  setUploadingGcashProof(false);
                                  e.target.value = '';
                                }
                              }}
                            />
                          </label>
                          {gcashProofUrl && (
                            <img
                              src={gcashProofUrl}
                              alt="GCash Proof"
                              style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #93c5fd' }}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Installment Application Form Download */}
                {paymentMode === 'installment' && (
                  <div style={{
                    padding: '1rem 1.15rem',
                    borderRadius: 'var(--radius-md)',
                    background: '#eff6ff',
                    border: '1.5px solid #93c5fd',
                    marginBottom: '1.25rem',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                      <i className="fa-solid fa-file-pdf" style={{ color: '#052e80', fontSize: '1.2rem', marginTop: '2px' }}></i>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.9rem', marginBottom: '4px' }}>
                          Installment Application Form (Annex A)
                        </div>
                        <p style={{ margin: '0 0 0.75rem', fontSize: '0.78rem', color: '#475569', lineHeight: 1.45 }}>
                          Download your auto-filled installment application &amp; contract PDF (15% downpayment: <strong>₱{Math.round(product.price * quantity * 0.15).toLocaleString()}</strong>) and submit it along with a valid government-issued ID.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const totalAmt = product.price * quantity;
                            const downpayment = Math.round(totalAmt * 0.15);
                            const fullName =
                              `${checkoutForm.firstName} ${checkoutForm.lastName}`.trim() ||
                              (typeof window !== 'undefined' ? sessionStorage.getItem('userName') || '' : '') ||
                              'Customer';
                            const fullAddress = [checkoutForm.address, checkoutForm.barangay, checkoutForm.city, checkoutForm.region]
                              .filter(Boolean)
                              .join(', ');
                            generateInstallmentApplicationPdf({
                              fullName,
                              address: fullAddress || undefined,
                              phone: checkoutForm.contact || undefined,
                              email: typeof window !== 'undefined' ? sessionStorage.getItem('userEmail') || undefined : undefined,
                              acUnit: `${product.brand} ${product.name} (x${quantity})`,
                              capacity: (product as any).horsepower || undefined,
                              totalContractPrice: totalAmt,
                              downpayment,
                              term: 6,
                              startDate: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
                            });
                          }}
                          style={{
                            padding: '0.55rem 1rem',
                            borderRadius: '8px',
                            border: 'none',
                            background: '#052e80',
                            color: '#ffffff',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                          }}
                        >
                          <i className="fa-solid fa-download"></i>
                          Download Application Form (PDF)
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Order Summary */}
                <div style={{
                  padding: '1rem 1.2rem', borderRadius: 'var(--radius-md)',
                  background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)',
                  marginBottom: '1.5rem', fontSize: '0.88rem',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                    <span style={{ color: 'var(--text-light)' }}>Ship to</span>
                    <span>{checkoutForm.address}, {checkoutForm.barangay}, {checkoutForm.city}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                    <span style={{ color: 'var(--text-light)' }}>Contact</span>
                    <span>{checkoutForm.contact}</span>
                  </div>
                  {(() => {
                    const deliveryInfo = calculateDeliveryFee({
                      address: `${checkoutForm.address} ${checkoutForm.barangay}`,
                      city: checkoutForm.city,
                      coords: checkoutForm.lat && checkoutForm.lng ? { lat: checkoutForm.lat, lng: checkoutForm.lng } : null,
                    });
                    const grandTotal = product.price * quantity + deliveryInfo.fee;
                    return (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', color: deliveryInfo.isWithinJasaan ? '#16a34a' : '#b45309', fontWeight: 600 }}>
                          <span>Delivery ({deliveryInfo.label})</span>
                          <span>{deliveryInfo.fee === 0 ? 'Free' : `₱${deliveryInfo.fee.toLocaleString()}`}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color)', marginTop: '0.5rem' }}>
                          <span style={{ fontWeight: 700 }}>Total</span>
                          <span style={{ fontWeight: 800, color: 'var(--accent-red)', fontSize: '1.1rem' }}>₱{grandTotal.toLocaleString()}</span>
                        </div>
                      </>
                    );
                  })()}
                </div>

                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button className="btn btn-secondary" style={{ flex: 1, padding: '0.8rem' }} onClick={() => setCheckoutStep(2)}>
                    <i className="fa-solid fa-arrow-left" style={{ marginRight: '6px' }}></i> Back
                  </button>
                  <button className="btn" style={{ flex: 2, padding: '0.85rem', background: 'var(--accent-red)' }} onClick={confirmPurchase}>
                    <i className="fa-solid fa-lock" style={{ marginRight: '6px' }}></i> Place Order
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Guest Auth Modal - Force Registration */}
      <AuthModal
        isOpen={showAuthModal}
        initialMode="signup"
        onClose={() => setShowAuthModal(false)}
        actionPrompt="Please create an account or sign in to proceed with this purchase."
        onSuccess={() => {
          if (pendingAction === 'cart') {
            handleAddToCart();
          } else if (pendingAction === 'buy') {
            handleBuyNow();
          }
          setPendingAction(null);
        }}
      />

      {/* FULLSCREEN IMAGE ZOOM LIGHTBOX MODAL */}
      {isZoomOpen && product && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 15, 29, 0.94)',
            backdropFilter: 'blur(10px)',
            zIndex: 999999,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '1.5rem',
          }}
          onClick={() => setIsZoomOpen(false)}
        >
          {/* Top Bar: Title & Controls */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              width: '100%',
              maxWidth: '1200px',
              margin: '0 auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <span style={{ fontSize: '0.78rem', color: '#38bdf8', fontWeight: 700, textTransform: 'uppercase' }}>
                {product.brand}
              </span>
              <h3 style={{ margin: 0, color: 'white', fontSize: '1.15rem', fontWeight: 800 }}>
                {product.name}
              </h3>
            </div>

            {/* Zoom Controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setZoomScale((prev) => Math.max(1, Number((prev - 0.5).toFixed(1))))}
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  color: 'white',
                  borderRadius: '8px',
                  width: '38px',
                  height: '38px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.9rem',
                }}
                title="Zoom Out"
              >
                <i className="fa-solid fa-magnifying-glass-minus"></i>
              </button>
              <span style={{ color: '#94a3b8', fontSize: '0.82rem', fontWeight: 700, minWidth: '45px', textAlign: 'center' }}>
                {Math.round(zoomScale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoomScale((prev) => Math.min(3, Number((prev + 0.5).toFixed(1))))}
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  color: 'white',
                  borderRadius: '8px',
                  width: '38px',
                  height: '38px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.9rem',
                }}
                title="Zoom In"
              >
                <i className="fa-solid fa-magnifying-glass-plus"></i>
              </button>
              <button
                type="button"
                onClick={() => setZoomScale(1)}
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  color: 'white',
                  borderRadius: '8px',
                  padding: '0 12px',
                  height: '38px',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                }}
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setIsZoomOpen(false)}
                style={{
                  background: 'rgba(239, 68, 68, 0.85)',
                  border: 'none',
                  color: 'white',
                  borderRadius: '8px',
                  width: '38px',
                  height: '38px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.2rem',
                  marginLeft: '8px',
                }}
                title="Close (Esc)"
              >
                &times;
              </button>
            </div>
          </div>

          {/* Center Image Viewport */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              position: 'relative',
              margin: '1rem 0',
            }}
            onClick={(e) => {
              e.stopPropagation();
              setZoomScale((prev) => (prev === 1 ? 2 : 1));
            }}
          >
            {/* Prev Image Arrow */}
            {(() => {
              const gallery: string[] = (product.images && product.images.length > 0)
                ? product.images
                : [product.image].filter(Boolean);
              if (gallery.length <= 1) return null;
              const currentIdx = gallery.indexOf(selectedImage || product.image);
              return (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const prevIdx = (currentIdx - 1 + gallery.length) % gallery.length;
                      setSelectedImage(gallery[prevIdx]);
                    }}
                    style={{
                      position: 'absolute',
                      left: '20px',
                      background: 'rgba(15, 23, 42, 0.75)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      color: 'white',
                      width: '46px',
                      height: '46px',
                      borderRadius: '50%',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.2rem',
                      zIndex: 10,
                      backdropFilter: 'blur(4px)',
                    }}
                  >
                    <i className="fa-solid fa-chevron-left"></i>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const nextIdx = (currentIdx + 1) % gallery.length;
                      setSelectedImage(gallery[nextIdx]);
                    }}
                    style={{
                      position: 'absolute',
                      right: '20px',
                      background: 'rgba(15, 23, 42, 0.75)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      color: 'white',
                      width: '46px',
                      height: '46px',
                      borderRadius: '50%',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.2rem',
                      zIndex: 10,
                      backdropFilter: 'blur(4px)',
                    }}
                  >
                    <i className="fa-solid fa-chevron-right"></i>
                  </button>
                </>
              );
            })()}

            <img
              src={selectedImage || product.image}
              alt={product.name}
              style={{
                maxWidth: '85vw',
                maxHeight: '70vh',
                objectFit: 'contain',
                transform: `scale(${zoomScale})`,
                transition: 'transform 0.25s ease-out',
                cursor: zoomScale > 1 ? 'zoom-out' : 'zoom-in',
                userSelect: 'none',
              }}
            />
          </div>

          {/* Bottom Thumbnails */}
          {(() => {
            const gallery: string[] = (product.images && product.images.length > 0)
              ? product.images
              : [product.image].filter(Boolean);
            if (gallery.length <= 1) return null;
            const currentImg = selectedImage || product.image;
            return (
              <div
                style={{
                  display: 'flex',
                  gap: '10px',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
                onClick={(e) => e.stopPropagation()}
              >
                {gallery.map((imgSrc: string, idx: number) => (
                  <div
                    key={idx}
                    onClick={() => { setSelectedImage(imgSrc); setZoomScale(1); }}
                    style={{
                      width: '65px',
                      height: '65px',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      border: currentImg === imgSrc ? '2.5px solid #38bdf8' : '1px solid rgba(255,255,255,0.2)',
                      background: 'rgba(255,255,255,0.06)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '3px',
                      transform: currentImg === imgSrc ? 'scale(1.08)' : 'scale(1)',
                      transition: 'all 0.2s',
                    }}
                  >
                    <img src={imgSrc} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}

    </>
  );
}
