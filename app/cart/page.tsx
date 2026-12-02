'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/Header';
import ReceiptModal, { ReceiptData } from '@/components/ReceiptModal';
import { useAppState } from '@/context/AppStateContext';
import { CartItem } from '@/lib/types';
import AddressAutocomplete from '@/components/AddressAutocomplete';
import GoogleMap from '@/components/GoogleMap';
import { compressAndUploadImage } from '@/lib/upload-image';

function GeocodedMap({ address, onLocationSelect }: { address: string; onLocationSelect?: (coords: { lat: number; lng: number }) => void }) {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (!address || address.length < 5) return;
    const timeout = setTimeout(() => {
      // Query OpenStreetMap Nominatim restricted to Region 10 (Northern Mindanao)
      fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address + ', Northern Mindanao, Philippines')}&viewbox=123.35,9.45,125.45,7.35&limit=1`)
        .then(r => r.json())
        .then(data => {
          if (data && data.length > 0) {
            const newCoords = { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
            setCoords(newCoords);
            if (onLocationSelect) onLocationSelect(newCoords);
          } else {
            // Default center: Cagayan de Oro City, Region 10
            const cdoCoords = { lat: 8.4864, lng: 124.6521 };
            setCoords(cdoCoords);
            if (onLocationSelect) onLocationSelect(cdoCoords);
          }
        })
        .catch(() => {
          const cdoCoords = { lat: 8.4864, lng: 124.6521 };
          setCoords(cdoCoords);
        });
    }, 800);
    return () => clearTimeout(timeout);
  }, [address]);

  return <GoogleMap height="220px" center={coords || { lat: 8.4864, lng: 124.6521 }} markerPosition={coords || { lat: 8.4864, lng: 124.6521 }} pinnable={true} onLocationSelect={onLocationSelect} />;
}

export default function CartPage() {
  const router = useRouter();
  const { state, setState, saveState } = useAppState();
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [selectedItemIds, setSelectedItemIds] = useState<(string | number)[]>([]);
  const [total, setTotal] = useState(0);

  const selectedItems = cartItems.filter(item => selectedItemIds.includes(item.id));
  const selectedTotal = selectedItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const allSelected = cartItems.length > 0 && selectedItemIds.length === cartItems.length;

  const toggleSelectItem = (id: string | number) => {
    setSelectedItemIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds(cartItems.map(item => item.id));
    }
  };

  // Keep total synced with selected items
  useEffect(() => {
    setTotal(selectedTotal);
  }, [selectedTotal]);

  // Checkout modal state
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [checkoutName, setCheckoutName] = useState('');
  const [checkoutPhone, setCheckoutPhone] = useState('');
  const [checkoutEmail, setCheckoutEmail] = useState('');
  const [checkoutAddress, setCheckoutAddress] = useState('');
  const [checkoutCity, setCheckoutCity] = useState('');
  const [checkoutPayment, setCheckoutPayment] = useState('Cash on Delivery');
  const [checkoutNotes, setCheckoutNotes] = useState('');
  const [checkoutReceipt, setCheckoutReceipt] = useState<ReceiptData | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [downpaymentProof, setDownpaymentProof] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [showDeliveryMap, setShowDeliveryMap] = useState(false);
  const [deliveryCoords, setDeliveryCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [saveToAddressBook, setSaveToAddressBook] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [dbProducts, setDbProducts] = useState<any[]>([]);
  const [expiredNoticeCount, setExpiredNoticeCount] = useState(0);
  const [favorites, setFavorites] = useState<any[]>([]);
  const [showFavorites, setShowFavorites] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && sessionStorage.getItem('isLoggedIn') === 'true') {
      fetch('/api/favorites')
        .then((r) => (r.ok ? r.json() : []))
        .then((data) => { if (Array.isArray(data)) setFavorites(data); })
        .catch(() => {});
    }
  }, []);

  const handleAddFavoriteToCart = async (p: any) => {
    const newItem: CartItem = {
      id: Date.now(),
      productId: p.id,
      name: `${p.brand} ${p.name}`.trim(),
      price: Number(p.price),
      brand: p.brand,
      image: p.image,
      quantity: 1,
      createdAt: new Date().toISOString(),
    };
    const existingIdx = cartItems.findIndex((c) => c.productId === p.id || c.name === newItem.name);
    let updated: CartItem[];
    if (existingIdx >= 0) {
      updated = cartItems.map((c, i) => (i === existingIdx ? { ...c, quantity: c.quantity + 1 } : c));
    } else {
      updated = [...cartItems, newItem];
    }
    setCartItems(updated);
    setSelectedItemIds((prev) => Array.from(new Set([...prev, updated[existingIdx >= 0 ? existingIdx : updated.length - 1].id])));
    localStorage.setItem('frostTechCart', JSON.stringify(updated));
    window.dispatchEvent(new Event('storage'));
    window.dispatchEvent(new Event('cartUpdated'));

    const userId = sessionStorage.getItem('userId');
    if (userId) {
      await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          productId: p.id,
          name: newItem.name,
          price: newItem.price,
          image: newItem.image,
          quantity: 1,
        }),
      }).catch(() => {});
    }
  };

  const isItemExpired = (item: CartItem, currentTime: number = Date.now()) => {
    const rawTime = (item.notice3Days && item.notice3DaysAt) ? item.notice3DaysAt : (item.createdAt || item.addedAt);
    if (!rawTime) return false;
    const addedTime = new Date(rawTime).getTime();
    if (isNaN(addedTime)) return false;
    const expiryTime = addedTime + 3 * 24 * 60 * 60 * 1000;
    return (expiryTime - currentTime) <= 0;
  };

  const getProductDetailUrl = (item: CartItem) => {
    if (item.productId && !item.productId.startsWith('PROD-')) {
      return `/product/${item.productId}`;
    }
    const cleanItemName = item.name.toLowerCase().trim();
    const found = dbProducts.find(p =>
      p.id === item.productId ||
      (p.slug && p.slug === item.productId) ||
      p.name.toLowerCase().trim() === cleanItemName ||
      `${p.brand} ${p.name}`.toLowerCase().trim() === cleanItemName ||
      cleanItemName.includes(p.name.toLowerCase().trim()) ||
      (p.brand && item.brand && p.brand.toLowerCase() === item.brand.toLowerCase() && cleanItemName.includes(p.name.toLowerCase()))
    );
    if (found) {
      return `/product/${found.slug || found.id}`;
    }
    return `/product/${item.productId || item.id}`;
  };

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch store products for matching detail links
  useEffect(() => {
    fetch('/api/products')
      .then(r => r.json())
      .then(data => { if (Array.isArray(data)) setDbProducts(data); })
      .catch(() => { });
  }, []);

  // Real-time automatic removal of expired cart items
  useEffect(() => {
    if (cartItems.length === 0) return;
    const expiredList = cartItems.filter(item => isItemExpired(item, now));
    if (expiredList.length > 0) {
      const remaining = cartItems.filter(item => !isItemExpired(item, now));
      setCartItems(remaining);
      calculateTotal(remaining);
      localStorage.setItem('frostTechCart', JSON.stringify(remaining));
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new Event('cartUpdated'));

      // Automatically release from database and restore inventory stock
      expiredList.forEach(exp => {
        fetch(`/api/cart?id=${exp.id}`, { method: 'DELETE' }).catch(() => { });
      });

      setExpiredNoticeCount(prev => prev + expiredList.length);
    }
  }, [now, cartItems]);

  useEffect(() => {
    const userId = sessionStorage.getItem('userId');
    const localCart: CartItem[] = (() => {
      try {
        const saved = JSON.parse(localStorage.getItem('frostTechCart') || '[]');
        return saved.filter((item: any) => !isItemExpired(item));
      } catch {
        return [];
      }
    })();

    if (userId) {
      // Fetch saved addresses from database
      fetch(`/api/addresses?userId=${userId}`)
        .then(res => res.json())
        .then(data => { if (Array.isArray(data)) setSavedAddresses(data); })
        .catch(() => { });

      // Fetch from API if logged in
      fetch(`/api/cart?userId=${userId}`)
        .then(res => res.json())
        .then(data => {
          let merged: CartItem[] = [];
          if (Array.isArray(data) && data.length > 0) {
            merged = [...data];
            // Merge any local items not yet in API
            localCart.forEach((loc) => {
              if (!merged.some(m => m.productId === loc.productId || (m.name === loc.name && m.brand === loc.brand))) {
                merged.push(loc);
                // Also persist to API for future visits
                fetch('/api/cart', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    userId,
                    productId: loc.productId || 'PROD-' + loc.id,
                    name: loc.name,
                    brand: loc.brand || '',
                    price: loc.price,
                    image: loc.image,
                    quantity: loc.quantity || 1
                  })
                }).catch(() => { });
              }
            });
          } else {
            // API returned empty or error, use localCart and sync to DB
            merged = localCart;
            localCart.forEach((loc) => {
              fetch('/api/cart', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  userId,
                  productId: loc.productId || 'PROD-' + loc.id,
                  name: loc.name,
                  brand: loc.brand || '',
                  price: loc.price,
                  image: loc.image,
                  quantity: loc.quantity || 1
                })
              }).catch(() => { });
            });
          }

          // Automatically purge expired items from merged list
          const activeItems = merged.filter(i => !isItemExpired(i));
          const expiredCount = merged.length - activeItems.length;
          if (expiredCount > 0) {
            merged.filter(i => isItemExpired(i)).forEach(exp => {
              fetch(`/api/cart?id=${exp.id}`, { method: 'DELETE' }).catch(() => { });
            });
            setExpiredNoticeCount(prev => prev + expiredCount);
            merged = activeItems;
          }

          setCartItems(merged);
          setSelectedItemIds(merged.map(i => i.id));
          calculateTotal(merged);
          localStorage.setItem('frostTechCart', JSON.stringify(merged));
          window.dispatchEvent(new Event('storage'));
        })
        .catch(err => {
          console.error('Cart fetch error, using local fallback:', err);
          const activeLocal = localCart.filter(i => !isItemExpired(i));
          setCartItems(activeLocal);
          setSelectedItemIds(activeLocal.map(i => i.id));
          calculateTotal(activeLocal);
        });

      // Check if new customer
      fetch(`/api/user/status?userId=${userId}`)
        .then(r => r.json())
        .then(data => setIsNewCustomer(data.isNewCustomer))
        .catch(console.error);
    } else {
      setIsNewCustomer(true);
      const activeLocal = localCart.filter(i => !isItemExpired(i));
      setCartItems(activeLocal);
      calculateTotal(activeLocal);
      localStorage.setItem('frostTechCart', JSON.stringify(activeLocal));
      window.dispatchEvent(new Event('storage'));
    }
  }, []);

  const getHoldTimeRemaining = (item: CartItem) => {
    const rawTime = (item.notice3Days && item.notice3DaysAt) ? item.notice3DaysAt : (item.createdAt || item.addedAt);
    const addedTime = rawTime ? new Date(rawTime).getTime() : Date.now();
    const expiryTime = addedTime + 3 * 24 * 60 * 60 * 1000;
    const diff = expiryTime - now;

    if (diff <= 0) {
      return { expired: true, text: 'Expired', hasNotice: !!item.notice3Days };
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    return {
      expired: false,
      text: `${days}d ${hours}h ${minutes}m ${seconds}s`,
      hasNotice: !!item.notice3Days,
    };
  };

  const calculateTotal = (items: CartItem[]) => {
    const sum = items.reduce((acc, item) => acc + item.price * item.quantity, 0);
    setTotal(sum);
  };

  const removeItem = async (id: string | number) => {
    const userId = sessionStorage.getItem('userId');
    const updated = cartItems.filter((item) => item.id !== id);
    setCartItems(updated);
    setSelectedItemIds(prev => prev.filter(i => i !== id));
    calculateTotal(updated);
    localStorage.setItem('frostTechCart', JSON.stringify(updated));
    window.dispatchEvent(new Event('storage'));

    if (userId) {
      try {
        await fetch(`/api/cart?id=${id}`, { method: 'DELETE' });
      } catch (e) {
        console.error('Error deleting cart item', e);
      }
    }
  };

  const updateQuantity = async (id: string | number, delta: number) => {
    let newQuantity = 1;
    const updated = cartItems.map((item) => {
      if (item.id === id) {
        newQuantity = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQuantity };
      }
      return item;
    });
    setCartItems(updated);
    calculateTotal(updated);
    localStorage.setItem('frostTechCart', JSON.stringify(updated));
    window.dispatchEvent(new Event('storage'));

    const userId = sessionStorage.getItem('userId');
    if (userId) {
      try {
        await fetch('/api/cart', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, quantity: newQuantity })
        });
      } catch (e) {
        console.error('Error updating cart item quantity', e);
      }
    }
  };

  const openCheckoutModal = () => {
    if (cartItems.length === 0) {
      alert('Your cart is empty. Please add items before checking out.');
      return;
    }
    if (selectedItems.length === 0) {
      alert('Please check at least one item using the checkbox to proceed to checkout.');
      return;
    }
    const userId = sessionStorage.getItem('userId');
    const isCustomer = sessionStorage.getItem('isCustomer') === 'true' || sessionStorage.getItem('userRole') === 'CUSTOMER';
    const isLoggedIn = sessionStorage.getItem('isLoggedIn') === 'true' && Boolean(userId) && userId !== 'guest' && isCustomer;
    if (!isLoggedIn) {
      alert('Please log in or sign up to continue to checkout.');
      router.push('/login?mode=signup');
      return;
    }
    setShowCheckoutModal(true);
  };

  const handleConfirmCheckout = async () => {
    if (!checkoutName.trim() || !checkoutPhone.trim() || !checkoutAddress.trim()) {
      alert('Please fill in all required fields.');
      return;
    }
    if (selectedItems.length === 0) {
      alert('Please select at least one item to proceed.');
      return;
    }
    const isAcInCart = selectedItems.some(item =>
      (item.price && item.price >= 8000) ||
      (item.category && (item.category.toLowerCase().includes('ac') || item.category.toLowerCase().includes('air'))) ||
      (item.name && (
        item.name.toLowerCase().includes('inverter') ||
        item.name.toLowerCase().includes('split') ||
        item.name.toLowerCase().includes('conditioner') ||
        item.name.toLowerCase().includes('ac') ||
        item.name.toLowerCase().includes('aircon')
      ))
    );
    if (isNewCustomer && isAcInCart && !downpaymentProof) {
      alert('Please upload proof of your 15% downpayment before placing your order. First-time AC buyers require a verified downpayment.');
      return;
    }

    setIsSubmitting(true);

    const userId = sessionStorage.getItem('userId') || 'CUS-NEW';
    // Use Date.now() and a random suffix to ensure uniqueness and prevent Prisma P2002 error
    const orderNo = `ORD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`;

    // Append coordinates if pinpoint was used
    const coordsString = deliveryCoords ? ` | COORDS:${deliveryCoords.lat},${deliveryCoords.lng}` : '';
    const finalLocation = `${checkoutAddress}${checkoutCity ? ', ' + checkoutCity : ''}${coordsString}`;

    const isInstallment = checkoutPayment === 'Installment';

    try {
      let res;
      if (isInstallment) {
        res = await fetch('/api/installments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            appId: 'APP-' + Math.floor(1000 + Math.random() * 9000),
            userId: userId || 'guest',
            name: checkoutName,
            location: finalLocation,
            item: selectedItems.map(i => `${i.quantity}x ${i.name}`).join(', '),
            term: 6, // Default for now
            employer: 'To be provided in-store',
            income: 'To be provided in-store',
            idType: 'To be provided in-store',
            status: 'PENDING',
            date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          }),
        });
      } else {
        const newOrder = {
          orderNo: orderNo,
          userId: userId,
          name: checkoutName,
          location: finalLocation,
          item: selectedItems.map(i => `${i.quantity}x ${i.name}`).join(', '),
          payment: checkoutPayment,
          date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          status: 'Processing',
          downpaymentProof: downpaymentProof
        };

        res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newOrder),
        });
      }

      if (!res.ok) {
        throw new Error('Failed to create purchase');
      }

      const savedOrder = await res.json();

      const newState = {
        ...state,
        orders: [savedOrder, ...state.orders]
      };

      setState(newState);
      saveState(newState);

      // Save to address book if requested
      if (saveToAddressBook && userId && userId !== 'CUS-NEW') {
        fetch('/api/addresses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            label: checkoutCity ? `Delivery (${checkoutCity})` : 'Delivery Address',
            fullAddress: finalLocation,
            phone: checkoutPhone,
            lat: deliveryCoords?.lat || null,
            lng: deliveryCoords?.lng || null,
            isDefault: false
          })
        }).catch(e => console.warn('Failed to save to address book:', e));
      }

      // Remove only checked / purchased items from cart
      const remainingItems = cartItems.filter(item => !selectedItemIds.includes(item.id));
      setCartItems(remainingItems);
      setSelectedItemIds(remainingItems.map(i => i.id));
      localStorage.setItem('frostTechCart', JSON.stringify(remainingItems));
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new Event('cartUpdated'));

      if (userId && userId !== 'CUS-NEW') {
        selectedItems.forEach(item => {
          fetch(`/api/cart?id=${item.id}`, { method: 'DELETE' }).catch(console.error);
        });
      }

      setIsSubmitting(false);
      setShowCheckoutModal(false);

      // Generate official customer receipt
      const receiptItems = selectedItems.map((item) => {
        const isSpare = /refrigerant|capacitor|copper|bracket|part|filter|freon/i.test(item.name);
        return {
          name: item.name,
          category: isSpare ? 'Spare Part' : 'AC Unit',
          quantity: item.quantity || 1,
          price: item.price,
        };
      });

      const orderReceipt: ReceiptData = {
        receiptNo: `FT-REC-${(savedOrder.orderNo || '').replace(/[^0-9]/g, '') || Math.floor(1000 + Math.random() * 9000)}`,
        orderNo: savedOrder.orderNo || 'ORD-NEW',
        date: savedOrder.date || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        customerName: checkoutName || 'Valued Customer',
        customerPhone: checkoutPhone,
        customerEmail: checkoutEmail || undefined,
        location: finalLocation,
        paymentMethod: checkoutPayment,
        status: isInstallment ? 'Pending Downpayment CI' : 'Processing Order',
        items: receiptItems.length > 0 ? receiptItems : [{ name: savedOrder.item || 'AC Unit', category: 'AC Unit', quantity: 1, price: selectedTotal }],
        subtotal: selectedTotal,
        deliveryFee: 0,
        installationFee: 0,
        totalAmount: selectedTotal,
        notes: checkoutNotes || 'FrostTech Official Purchase Order Receipt.',
      };

      setCheckoutReceipt(orderReceipt);
      setShowReceiptModal(true);
    } catch (err) {
      console.error(err);
      alert('There was an error processing your order. Please try again.');
      setIsSubmitting(false);
    }
  };

  const handleDownloadInstallmentForm = () => {
    const formContent = `
=============================================================
         FROSTECH — INSTALLMENT APPLICATION FORM
=============================================================

Date: ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}

-------------------------------------------------------------
                     APPLICANT INFORMATION
-------------------------------------------------------------
Full Name:      ________________________________________
Date of Birth:  ________________________________________
Address:        ________________________________________
City:           ________________________________________
Contact No:     ________________________________________
Email:          ________________________________________

-------------------------------------------------------------
                    EMPLOYMENT DETAILS
-------------------------------------------------------------
Employer:       ________________________________________
Position:       ________________________________________
Monthly Income: ________________________________________
Length of Stay:  ________________________________________

-------------------------------------------------------------
                   VALID ID INFORMATION
-------------------------------------------------------------
ID Type:        ________________________________________
ID Number:      ________________________________________
Date Issued:    ________________________________________

-------------------------------------------------------------
                       ORDER DETAILS
-------------------------------------------------------------
${selectedItems.map(i => `${i.quantity}x ${i.name}  —  ₱${(i.price * i.quantity).toLocaleString()}`).join('\n')}

Total Amount:   ₱${total.toLocaleString()}
Payment Plan:   Installment

-------------------------------------------------------------
                    TERMS & CONDITIONS
-------------------------------------------------------------
1. The applicant agrees to pay the monthly installment on
   or before the due date.
2. Late payments may incur a penalty of 3% per month.
3. FrostTech reserves the right to repossess the unit in
   case of non-payment exceeding 3 months.
4. A valid government-issued ID is required.

-------------------------------------------------------------
                        SIGNATURES
-------------------------------------------------------------

Applicant Signature: ___________________  Date: ___________

FrostTech Representative: ______________  Date: ___________

=============================================================
    Please submit this form to any FrostTech branch or
         email it to support@frostech.com
=============================================================
`;
    const blob = new Blob([formContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'FrostTech_Installment_Application.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <Header />

      <main style={{
        maxWidth: '1100px',
        margin: '0 auto',
        padding: '2rem 5%',
        minHeight: 'calc(100vh - 70px)',
      }}>
        {/* Page Title */}
        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontSize: '1.8rem',
          fontWeight: 700,
          color: '#0f172a',
          marginBottom: '2rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
        }}>
          <i className="fa-solid fa-cart-shopping" style={{ color: '#0284c7' }}></i>
          Shopping Cart
          {cartItems.length > 0 && (
            <span style={{
              fontSize: '0.85rem',
              fontWeight: 500,
              color: '#64748b',
              marginLeft: '0.25rem',
            }}>
              ({cartItems.length} {cartItems.length === 1 ? 'item' : 'items'})
            </span>
          )}
        </h1>

        {/* Continue Shopping & Favorites Button */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.5rem' }}>
          <Link href="/" style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            color: '#0284c7',
            fontSize: '0.9rem',
            fontWeight: 600,
            textDecoration: 'none',
          }}>
            <i className="fa-solid fa-arrow-left"></i> Continue Shopping
          </Link>

          <button
            type="button"
            onClick={() => setShowFavorites((prev) => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.55rem 1rem',
              borderRadius: '10px',
              border: showFavorites ? '1.5px solid #e11d48' : '1.5px solid #cbd5e1',
              background: showFavorites ? '#fff1f2' : '#ffffff',
              color: showFavorites ? '#e11d48' : '#0f172a',
              fontSize: '0.88rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
            }}
          >
            <i className="fa-solid fa-heart" style={{ color: '#e11d48' }}></i>
            My Favorites ({favorites.length})
          </button>
        </div>

        {/* Favorites Panel in Cart */}
        {showFavorites && (
          <div style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '16px',
            padding: '1.25rem',
            marginBottom: '1.5rem',
            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
                <i className="fa-solid fa-heart" style={{ color: '#e11d48', marginRight: '8px' }}></i>
                Saved Favorites ({favorites.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowFavorites(false)}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: '1.1rem' }}
              >
                &times;
              </button>
            </div>

            {favorites.length === 0 ? (
              <p style={{ margin: 0, color: '#64748b', fontSize: '0.88rem' }}>
                No favorite items saved yet. Click the heart icon on any product to save it here (even if out of stock).
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {favorites.map((fav) => {
                  const p = fav.product;
                  if (!p) return null;
                  return (
                    <div key={fav.favoriteId} style={{ border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.9rem', background: '#f8fafc' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', flexWrap: 'wrap' }}>
                        <img
                          src={p.image}
                          alt={p.name}
                          style={{ width: '64px', height: '64px', objectFit: 'contain', borderRadius: '8px', background: '#ffffff', border: '1px solid #e2e8f0' }}
                        />
                        <div style={{ flex: '1 1 200px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0284c7', textTransform: 'uppercase' }}>{p.brand}</span>
                            {fav.isOutOfStock ? (
                              <span style={{ fontSize: '0.7rem', fontWeight: 700, background: '#fee2e2', color: '#b91c1c', padding: '2px 8px', borderRadius: '999px' }}>
                                Out of Stock
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.7rem', fontWeight: 700, background: '#dcfce7', color: '#15803d', padding: '2px 8px', borderRadius: '999px' }}>
                                In Stock ({fav.totalStock})
                              </span>
                            )}
                          </div>
                          <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>{p.name}</div>
                          <div style={{ fontWeight: 800, color: '#0284c7', fontSize: '0.92rem' }}>₱{Number(p.price).toLocaleString()}</div>
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                          {!fav.isOutOfStock && (
                            <button
                              type="button"
                              onClick={() => handleAddFavoriteToCart(p)}
                              className="btn btn-buy"
                              style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem' }}
                            >
                              <i className="fa-solid fa-cart-plus" style={{ marginRight: '4px' }}></i> Add to Cart
                            </button>
                          )}
                          <Link
                            href={`/product/${p.slug || p.id}`}
                            className="btn btn-secondary"
                            style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem', textDecoration: 'none' }}
                          >
                            Details
                          </Link>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch('/api/favorites', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ productId: p.id }),
                              });
                              setFavorites((prev) => prev.filter((item) => item.productId !== p.id));
                            }}
                            style={{
                              padding: '0.45rem 0.7rem',
                              borderRadius: '8px',
                              border: '1px solid #fecdd3',
                              background: '#fff1f2',
                              color: '#e11d48',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      {fav.isOutOfStock && Array.isArray(fav.similarProducts) && fav.similarProducts.length > 0 && (
                        <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px dashed #cbd5e1' }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#b45309', marginBottom: '0.5rem' }}>
                            Similar In-Stock Items:
                          </div>
                          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                            {fav.similarProducts.map((sim: any) => (
                              <Link
                                key={sim.id}
                                href={`/product/${sim.slug || sim.id}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  padding: '0.4rem 0.7rem',
                                  borderRadius: '8px',
                                  border: '1px solid #e2e8f0',
                                  background: '#ffffff',
                                  textDecoration: 'none',
                                  color: '#0f172a',
                                  fontSize: '0.78rem',
                                  fontWeight: 600,
                                }}
                              >
                                <span>{sim.brand} {sim.name}</span>
                                <span style={{ color: '#0284c7', fontWeight: 800 }}>₱{Number(sim.price).toLocaleString()}</span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 3-Day Reservation Policy Notice */}
        {cartItems.length > 0 && (
          <div style={{
            background: '#e0f2fe',
            border: '1px solid #bae6fd',
            borderRadius: 'var(--radius-lg)',
            padding: '1rem 1.4rem',
            marginBottom: '1.75rem',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            boxShadow: '0 2px 10px rgba(2, 132, 199, 0.08)',
          }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              background: '#0284c7',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.15rem',
              flexShrink: 0,
            }}>
              <i className="fa-solid fa-clock-rotate-left"></i>
            </div>
            <div>
              <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: '#0369a1' }}>
                3-Day Cart Reservation Policy
              </h4>
              <p style={{ margin: '3px 0 0', fontSize: '0.85rem', color: '#334155', lineHeight: 1.4 }}>
                Items added to your cart are reserved for <strong>3 days</strong> to proceed to checkout and payment. If payment is not completed within 3 days, items automatically release back to store inventory stock.
              </p>
            </div>
          </div>
        )}

        {/* Automatic Expiration Notice Banner */}
        {expiredNoticeCount > 0 && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '12px',
            padding: '1rem 1.25rem',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: '#ef4444',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}>
                <i className="fa-solid fa-clock-rotate-left"></i>
              </div>
              <div>
                <p style={{ margin: 0, fontWeight: 700, color: '#b91c1c', fontSize: '0.9rem' }}>
                  Reservation Time Limit Reached
                </p>
                <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#7f1d1d' }}>
                  {expiredNoticeCount} item{expiredNoticeCount > 1 ? 's were' : ' was'} automatically removed from your cart because the 3-day hold expired and released back to stock.
                </p>
              </div>
            </div>
            <button
              onClick={() => setExpiredNoticeCount(0)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#b91c1c',
                cursor: 'pointer',
                fontSize: '1.25rem',
                padding: '4px 8px',
              }}
            >
              &times;
            </button>
          </div>
        )}

        {cartItems.length === 0 ? (
          /* Empty Cart State */
          <div style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 'var(--radius-lg)',
            padding: '5rem 2rem',
            textAlign: 'center',
            boxShadow: '0 4px 20px rgba(0,0,0,0.05)',
          }}>
            <i className="fa-solid fa-cart-shopping" style={{
              fontSize: '4rem',
              color: '#cbd5e1',
              marginBottom: '1.5rem',
              display: 'block',
            }}></i>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.75rem' }}>
              Your cart is empty
            </h2>
            <p style={{ color: '#64748b', marginBottom: '2rem', fontSize: '0.95rem' }}>
              Looks like you haven&apos;t added any air conditioners yet.
            </p>
            <Link href="/" className="btn btn-buy" style={{
              padding: '0.8rem 2rem',
              fontSize: '1rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}>
              <i className="fa-solid fa-store"></i> Start Shopping
            </Link>
          </div>
        ) : (
          /* Cart Content */
          <div className="cart-grid" style={{
            display: 'grid',
            gridTemplateColumns: '1fr 340px',
            gap: '2rem',
            alignItems: 'flex-start',
          }}>
            {/* Cart Items */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Select All & Selection Header Bar */}
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: 'var(--radius-lg)',
                padding: '0.85rem 1.25rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                boxShadow: 'var(--shadow-sm)',
              }}>
                <label style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  cursor: 'pointer',
                  fontSize: '0.92rem',
                  fontWeight: 700,
                  color: 'var(--text-dark)',
                  userSelect: 'none',
                }}>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                    style={{
                      width: '20px',
                      height: '20px',
                      accentColor: '#0284c7',
                      cursor: 'pointer',
                    }}
                  />
                  <span>Select All ({cartItems.length} {cartItems.length === 1 ? 'item' : 'items'})</span>
                </label>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-light)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-circle-check" style={{ color: selectedItemIds.length > 0 ? '#38bdf8' : 'var(--text-light)' }}></i>
                  <span><strong>{selectedItemIds.length}</strong> of {cartItems.length} selected</span>
                </div>
              </div>

              {cartItems.map((item) => {
                const productUrl = getProductDetailUrl(item);
                return (
                  <div key={item.id} className="cart-item-card" style={{
                    background: 'var(--bg-card)',
                    border: selectedItemIds.includes(item.id) ? '1px solid rgba(56, 189, 248, 0.4)' : '1px solid rgba(255,255,255,0.06)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '1.25rem',
                    display: 'flex',
                    gap: '1.25rem',
                    alignItems: 'center',
                    opacity: selectedItemIds.includes(item.id) ? 1 : 0.65,
                    transition: 'all 0.2s ease',
                  }}>
                    {/* Item Selection Checkbox */}
                    <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', padding: '0.25rem' }} title={selectedItemIds.includes(item.id) ? "Uncheck to exclude from checkout" : "Check to include in checkout"}>
                      <input
                        type="checkbox"
                        checked={selectedItemIds.includes(item.id)}
                        onChange={() => toggleSelectItem(item.id)}
                        style={{
                          width: '20px',
                          height: '20px',
                          accentColor: '#0284c7',
                          cursor: 'pointer',
                        }}
                      />
                    </label>
                    {/* Clickable Product Image */}
                    <Link
                      href={productUrl}
                      title={`View ${item.name} details`}
                      style={{
                        width: '100px',
                        height: '100px',
                        background: 'var(--media-bg)',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-color)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '0.5rem',
                        flexShrink: 0,
                        cursor: 'pointer',
                        transition: 'border-color 0.2s, transform 0.2s',
                        textDecoration: 'none',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = 'var(--primary)';
                        e.currentTarget.style.transform = 'scale(1.02)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = 'var(--border-color)';
                        e.currentTarget.style.transform = 'scale(1)';
                      }}
                    >
                      <Image
                        src={item.image || '/hero-bg.png'}
                        alt={item.name}
                        width={80}
                        height={80}
                        style={{ objectFit: 'contain' }}
                      />
                    </Link>

                    {/* Product Info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                        <span style={{
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          color: 'var(--primary)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                        }}>
                          {item.brand}
                        </span>
                        <Link
                          href={productUrl}
                          style={{
                            fontSize: '0.75rem',
                            color: 'var(--primary)',
                            fontWeight: 600,
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                          }}
                        >
                          <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: '0.65rem' }}></i> View Details
                        </Link>
                      </div>

                      <Link
                        href={productUrl}
                        title={`View ${item.name} details`}
                        style={{ textDecoration: 'none' }}
                      >
                        <h3 style={{
                          fontSize: '1.05rem',
                          fontWeight: 700,
                          color: 'var(--text-dark)',
                          marginBottom: '0.4rem',
                          lineHeight: 1.3,
                          cursor: 'pointer',
                          transition: 'color 0.2s',
                        }}
                          onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--primary)')}
                          onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-dark)')}
                        >
                          {item.name}
                        </h3>
                      </Link>

                      <p style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: '1.2rem',
                        fontWeight: 800,
                        color: 'var(--accent-red)',
                        marginBottom: 0,
                      }}>
                        ₱{(item.price * item.quantity).toLocaleString()}
                        {item.quantity > 1 && (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-light)', fontWeight: 500, marginLeft: '0.5rem' }}>
                            (₱{item.price.toLocaleString()} each)
                          </span>
                        )}
                      </p>

                      {/* 3-Day Hold Countdown Pill */}
                      {(() => {
                        const hold = getHoldTimeRemaining(item);
                        return (
                          <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            marginTop: '0.45rem',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            background: hold.expired ? 'rgba(239, 68, 68, 0.2)' : hold.hasNotice ? 'rgba(234, 88, 12, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                            color: hold.expired ? '#ef4444' : hold.hasNotice ? '#ea580c' : '#f59e0b',
                            border: hold.expired ? '1px solid rgba(239, 68, 68, 0.4)' : hold.hasNotice ? '1px solid rgba(234, 88, 12, 0.5)' : '1px solid rgba(245, 158, 11, 0.4)',
                          }}>
                            <i className={`fa-solid ${hold.expired ? 'fa-triangle-exclamation' : hold.hasNotice ? 'fa-bell' : 'fa-hourglass-half'}`}></i>
                            <span>
                              {hold.expired
                                ? 'Expired — releasing back to stock...'
                                : hold.hasNotice
                                  ? `3-Day Admin Notice: ${hold.text} remaining to checkout`
                                  : `Cart Hold: ${hold.text} to proceed for payment`}
                            </span>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Quantity + Delete */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.75rem' }}>
                      <button
                        onClick={() => removeItem(item.id)}
                        title="Remove Item"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-light)',
                          cursor: 'pointer',
                          fontSize: '0.9rem',
                          padding: '4px',
                          transition: 'color 0.2s',
                        }}
                        onMouseOver={(e) => (e.currentTarget.style.color = 'var(--accent-red)')}
                        onMouseOut={(e) => (e.currentTarget.style.color = 'var(--text-light)')}
                      >
                        <i className="fa-solid fa-trash"></i>
                      </button>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        border: '1px solid var(--border-color)',
                        borderRadius: '8px',
                        overflow: 'hidden',
                      }}>
                        <button
                          onClick={() => updateQuantity(item.id, -1)}
                          style={{
                            background: 'var(--bg-card-alt)',
                            border: 'none',
                            color: 'var(--text-light)',
                            padding: '0.4rem 0.75rem',
                            cursor: 'pointer',
                            fontSize: '1rem',
                            fontWeight: 700,
                          }}
                        >−</button>
                        <span style={{
                          padding: '0.4rem 0.9rem',
                          fontSize: '0.9rem',
                          fontWeight: 600,
                          color: 'var(--text-dark)',
                          minWidth: '2rem',
                          textAlign: 'center',
                        }}>
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateQuantity(item.id, 1)}
                          style={{
                            background: 'var(--bg-card-alt)',
                            border: 'none',
                            color: 'var(--text-light)',
                            padding: '0.4rem 0.75rem',
                            cursor: 'pointer',
                            fontSize: '1rem',
                            fontWeight: 700,
                          }}
                        >+</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Order Summary */}
            <div style={{
              position: 'sticky',
              top: '90px',
            }}>
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid rgba(255,255,255,0.06)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.75rem',
                boxShadow: 'var(--shadow-md)',
              }}>
                <h3 style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.15rem',
                  fontWeight: 700,
                  color: 'var(--text-dark)',
                  marginBottom: '1.25rem',
                  paddingBottom: '1rem',
                  borderBottom: '1px solid var(--border-color)',
                }}>
                  Order Summary
                </h3>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.25rem', fontSize: '0.9rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-light)' }}>
                    <span>Subtotal ({selectedItems.length} of {cartItems.length} selected)</span>
                    <span style={{ color: 'var(--text-dark)', fontWeight: 600 }}>₱{total.toLocaleString()}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-light)' }}>
                    <span>Shipping Fee</span>
                    <span style={{ color: '#28a745', fontWeight: 600 }}>FREE</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-light)' }}>
                    <span>Installation Fee</span>
                    <span style={{ color: '#28a745', fontWeight: 600 }}>FREE</span>
                  </div>
                </div>

                <div style={{
                  borderTop: '1px solid var(--border-color)',
                  paddingTop: '1.25rem',
                  marginBottom: '1.5rem',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                    <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-dark)' }}>Total</span>
                    <span style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: '1.6rem',
                      fontWeight: 800,
                      color: 'var(--accent-red)',
                    }}>
                      ₱{total.toLocaleString()}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-light)', textAlign: 'right', marginTop: '0.3rem' }}>
                    VAT included, where applicable
                  </p>
                </div>

                <button
                  onClick={openCheckoutModal}
                  disabled={selectedItems.length === 0}
                  className="btn"
                  style={{
                    width: '100%',
                    padding: '0.9rem',
                    background: selectedItems.length === 0 ? '#64748b' : 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)',
                    color: '#ffffff',
                    border: 'none',
                    fontSize: '1rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    boxShadow: selectedItems.length === 0 ? 'none' : '0 8px 24px -6px rgba(2, 132, 199, 0.5)',
                    cursor: selectedItems.length === 0 ? 'not-allowed' : 'pointer',
                    opacity: selectedItems.length === 0 ? 0.65 : 1,
                  }}
                >
                  Proceed to Checkout {selectedItems.length > 0 ? `(${selectedItems.length})` : ''} <i className="fa-solid fa-arrow-right"></i>
                </button>
                {selectedItems.length === 0 && (
                  <p style={{ fontSize: '0.78rem', color: '#fbbf24', textAlign: 'center', marginTop: '0.6rem', marginBottom: 0 }}>
                    <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: '4px' }}></i> Check at least 1 item to proceed
                  </p>
                )}

                <div style={{
                  marginTop: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  fontSize: '0.78rem',
                  color: 'var(--text-light)',
                }}>
                  <i className="fa-solid fa-shield-halved" style={{ color: 'var(--primary)' }}></i>
                  Secure Checkout & Encryption
                </div>
              </div>

              {/* Trust Badges */}
              <div style={{
                marginTop: '1rem',
                background: 'var(--bg-card)',
                border: '1px solid rgba(255,255,255,0.06)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.25rem',
              }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.82rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text-light)' }}>
                    <i className="fa-solid fa-truck-fast" style={{ color: 'var(--primary)', fontSize: '1rem', width: '20px', textAlign: 'center' }}></i>
                    <span>Free Standard Delivery Nationwide</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text-light)' }}>
                    <i className="fa-solid fa-screwdriver-wrench" style={{ color: 'var(--primary)', fontSize: '1rem', width: '20px', textAlign: 'center' }}></i>
                    <span>Free Professional Installation</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text-light)' }}>
                    <i className="fa-solid fa-rotate-left" style={{ color: 'var(--primary)', fontSize: '1rem', width: '20px', textAlign: 'center' }}></i>
                    <span>7-Day Easy Returns</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text-light)' }}>
                    <i className="fa-solid fa-award" style={{ color: 'var(--primary)', fontSize: '1rem', width: '20px', textAlign: 'center' }}></i>
                    <span>100% Authentic Products</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>\n      {/* ========== CHECKOUT MODAL ========== */}
      {showCheckoutModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, padding: '1rem',
        }} onClick={() => setShowCheckoutModal(false)}>
          <div onClick={e => e.stopPropagation()} style={{
            background: 'var(--bg-card)', border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: '560px',
            maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '1.5rem 1.75rem 1rem', borderBottom: '1px solid var(--border-color)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 700, color: 'var(--text-dark)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <i className="fa-solid fa-credit-card" style={{ color: 'var(--primary)' }}></i> Checkout
              </h2>
              <button onClick={() => setShowCheckoutModal(false)} style={{
                background: 'none', border: 'none', color: 'var(--text-light)',
                fontSize: '1.3rem', cursor: 'pointer', padding: '0.25rem',
              }}>
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.5rem 1.75rem' }}>
              {/* Customer Information */}
              <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-dark)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <i className="fa-solid fa-user" style={{ color: 'var(--primary)', fontSize: '0.85rem' }}></i> Customer Information
              </h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.25rem' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '0.3rem' }}>Full Name <span style={{ color: 'var(--accent-red)' }}>*</span></label>
                  <input type="text" value={checkoutName} onChange={e => setCheckoutName(e.target.value)} placeholder="Juan Dela Cruz" style={{
                    width: '100%', padding: '0.7rem 0.9rem', border: '1px solid var(--border-color)', borderRadius: '8px',
                    fontSize: '0.9rem', fontFamily: 'inherit', background: 'rgba(255,255,255,0.03)', color: 'var(--text-dark)',
                  }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '0.3rem' }}>Phone <span style={{ color: 'var(--accent-red)' }}>*</span></label>
                  <input type="tel" value={checkoutPhone} onChange={e => setCheckoutPhone(e.target.value)} placeholder="0917-123-4567" style={{
                    width: '100%', padding: '0.7rem 0.9rem', border: '1px solid var(--border-color)', borderRadius: '8px',
                    fontSize: '0.9rem', fontFamily: 'inherit', background: 'rgba(255,255,255,0.03)', color: 'var(--text-dark)',
                  }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '0.3rem' }}>Email</label>
                  <input type="email" value={checkoutEmail} onChange={e => setCheckoutEmail(e.target.value)} placeholder="juan@email.com" style={{
                    width: '100%', padding: '0.7rem 0.9rem', border: '1px solid var(--border-color)', borderRadius: '8px',
                    fontSize: '0.9rem', fontFamily: 'inherit', background: 'rgba(255,255,255,0.03)', color: 'var(--text-dark)',
                  }} />
                </div>
              </div>

              {/* Delivery Address */}
              <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-dark)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <i className="fa-solid fa-location-dot" style={{ color: 'var(--primary)', fontSize: '0.85rem' }}></i> Delivery Address
              </h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.25rem' }}>
                {savedAddresses.length > 0 && (
                  <div style={{ gridColumn: '1 / -1', marginBottom: '0.5rem', background: 'rgba(0,155,213,0.06)', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(0,155,213,0.2)' }}>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary)', marginBottom: '0.35rem' }}>
                      <i className="fa-solid fa-bookmark" style={{ marginRight: '6px' }}></i> Choose from Saved Address Book
                    </label>
                    <select
                      value={selectedAddressId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setSelectedAddressId(id);
                        const found = savedAddresses.find(a => a.id === id);
                        if (found) {
                          setCheckoutAddress(found.fullAddress);
                          if (found.phone) setCheckoutPhone(found.phone);
                          if (found.lat && found.lng) {
                            setDeliveryCoords({ lat: found.lat, lng: found.lng });
                          }
                        }
                      }}
                      style={{
                        width: '100%', padding: '0.65rem 0.85rem', border: '1px solid var(--border-color)', borderRadius: '6px',
                        fontSize: '0.88rem', fontFamily: 'inherit', background: 'var(--bg-card)', color: 'var(--text-dark)', fontWeight: 600
                      }}
                    >
                      <option value="">-- Or enter / search address manually below --</option>
                      {savedAddresses.map(addr => (
                        <option key={addr.id} value={addr.id}>
                          {addr.label}: {addr.fullAddress} {addr.isDefault ? '(Default)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '0.3rem' }}>Street Address <span style={{ color: 'var(--accent-red)' }}>*</span></label>
                  <AddressAutocomplete
                    value={checkoutAddress}
                    onChange={setCheckoutAddress}
                    onPlaceSelected={(addr) => setCheckoutAddress(addr)}
                    placeholder="123 Main St, Brgy. San Antonio"
                    style={{
                      width: '100%', padding: '0.7rem 0.9rem', border: '1px solid var(--border-color)', borderRadius: '8px',
                      fontSize: '0.9rem', fontFamily: 'inherit', background: 'rgba(255,255,255,0.03)', color: 'var(--text-dark)',
                    }}
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '0.3rem' }}>City / Municipality</label>
                  <input type="text" value={checkoutCity} onChange={e => setCheckoutCity(e.target.value)} placeholder="Makati City" style={{
                    width: '100%', padding: '0.7rem 0.9rem', border: '1px solid var(--border-color)', borderRadius: '8px',
                    fontSize: '0.9rem', fontFamily: 'inherit', background: 'rgba(255,255,255,0.03)', color: 'var(--text-dark)',
                  }} />
                </div>

                {/* Save to address book option */}
                <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '8px', margin: '0.25rem 0' }}>
                  <input
                    type="checkbox"
                    id="saveToAddressBook"
                    checked={saveToAddressBook}
                    onChange={e => setSaveToAddressBook(e.target.checked)}
                    style={{ cursor: 'pointer', width: '16px', height: '16px', accentColor: 'var(--primary)' }}
                  />
                  <label htmlFor="saveToAddressBook" style={{ fontSize: '0.82rem', color: 'var(--text-dark)', cursor: 'pointer', fontWeight: 500 }}>
                    Save this address to my Address Book for future services & deliveries
                  </label>
                </div>

                {/* Pinpoint on Map */}
                <div style={{ gridColumn: '1 / -1', marginTop: '0.25rem' }}>
                  <button
                    type="button"
                    onClick={() => setShowDeliveryMap(!showDeliveryMap)}
                    style={{
                      background: 'transparent', border: '1px solid var(--primary)', color: 'var(--primary)',
                      padding: '0.55rem 1rem', borderRadius: '8px', fontSize: '0.85rem', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'inherit', fontWeight: 600,
                      transition: 'all 0.2s',
                    }}
                  >
                    <i className="fa-solid fa-map-location-dot"></i>
                    {showDeliveryMap ? 'Hide Map' : 'Pinpoint Delivery Location on Map'}
                  </button>
                  {showDeliveryMap && (
                    <div style={{ marginTop: '0.75rem', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
                      <GeocodedMap
                        address={`${checkoutAddress} ${checkoutCity}`}
                        onLocationSelect={(coords) => setDeliveryCoords(coords)}
                      />
                      {deliveryCoords && (
                        <div style={{
                          padding: '0.5rem 0.75rem', background: 'rgba(0,155,213,0.08)',
                          fontSize: '0.78rem', color: 'var(--primary)', fontWeight: 600,
                          display: 'flex', alignItems: 'center', gap: '6px',
                        }}>
                          <i className="fa-solid fa-check-circle"></i>
                          Location pinned: {deliveryCoords.lat.toFixed(6)}, {deliveryCoords.lng.toFixed(6)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Method */}
              <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-dark)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <i className="fa-solid fa-wallet" style={{ color: 'var(--primary)', fontSize: '0.85rem' }}></i> Payment Method
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.25rem' }}>
                {['Cash on Delivery', 'Credit Card', 'GCash / E-Wallet', 'Installment'].map(method => (
                  <label key={method} style={{
                    display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 1rem',
                    border: `1.5px solid ${checkoutPayment === method ? 'var(--primary)' : 'var(--border-color)'}`,
                    borderRadius: '10px', cursor: 'pointer', transition: 'all 0.2s',
                    background: checkoutPayment === method ? 'rgba(59, 130, 246, 0.06)' : 'transparent',
                  }}>
                    <input type="radio" name="payment" value={method} checked={checkoutPayment === method} onChange={() => setCheckoutPayment(method)} style={{ accentColor: 'var(--primary)' }} />
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-dark)' }}>{method}</span>
                      {method === 'Cash on Delivery' && <p style={{ fontSize: '0.75rem', color: 'var(--text-light)', margin: '0.15rem 0 0' }}>Pay when your unit arrives</p>}
                      {method === 'Credit Card' && <p style={{ fontSize: '0.75rem', color: 'var(--text-light)', margin: '0.15rem 0 0' }}>Visa, Mastercard, JCB</p>}
                      {method === 'GCash / E-Wallet' && <p style={{ fontSize: '0.75rem', color: 'var(--text-light)', margin: '0.15rem 0 0' }}>GCash, Maya, GrabPay</p>}
                      {method === 'Installment' && <p style={{ fontSize: '0.75rem', color: 'var(--text-light)', margin: '0.15rem 0 0' }}>6, 12, or 24 months — approval required</p>}
                    </div>
                    <i className={`fa-solid ${method === 'Cash on Delivery' ? 'fa-money-bill-wave' :
                      method === 'Credit Card' ? 'fa-credit-card' :
                        method === 'GCash / E-Wallet' ? 'fa-mobile-screen-button' :
                          'fa-calendar-check'
                      }`} style={{ color: checkoutPayment === method ? 'var(--primary)' : 'var(--text-light)', fontSize: '1.1rem' }}></i>
                  </label>
                ))}
              </div>

              {/* Installment Download Section */}
              {checkoutPayment === 'Installment' && (
                <div style={{
                  background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.2)',
                  borderRadius: '10px', padding: '1rem 1.25rem', marginBottom: '1.25rem',
                }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                    <i className="fa-solid fa-circle-info" style={{ color: 'var(--primary)', marginTop: '0.15rem' }}></i>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-dark)', marginBottom: '0.4rem' }}>
                        Installment Application Required
                      </p>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-light)', marginBottom: '0.75rem', lineHeight: 1.5 }}>
                        Please download and fill out the installment application form. Submit it along with a valid government-issued ID to our branch or via email for approval.
                      </p>
                      <button onClick={handleDownloadInstallmentForm} className="btn" style={{
                        padding: '0.55rem 1.25rem', fontSize: '0.85rem', fontWeight: 600,
                        background: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
                      }}>
                        <i className="fa-solid fa-download"></i> Download Installment Form
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Order Notes */}
              <div style={{ marginBottom: '1.5rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-light)', marginBottom: '0.3rem' }}>Order Notes (optional)</label>
                <textarea value={checkoutNotes} onChange={e => setCheckoutNotes(e.target.value)} rows={2} placeholder="Any special instructions for delivery..." style={{
                  width: '100%', padding: '0.7rem 0.9rem', border: '1px solid var(--border-color)', borderRadius: '8px',
                  fontSize: '0.9rem', fontFamily: 'inherit', background: 'rgba(255,255,255,0.03)', color: 'var(--text-dark)', resize: 'vertical',
                }} />
              </div>

              {/* Downpayment Proof Upload */}
              {isNewCustomer && selectedItems.some(item =>
                (item.price && item.price >= 8000) ||
                (item.category && (item.category.toLowerCase().includes('ac') || item.category.toLowerCase().includes('air'))) ||
                (item.name && (item.name.toLowerCase().includes('inverter') || item.name.toLowerCase().includes('split') || item.name.toLowerCase().includes('conditioner') || item.name.toLowerCase().includes('aircon')))
              ) && (
                  <div style={{ marginBottom: '1.5rem', background: 'rgba(56, 189, 248, 0.08)', padding: '1rem', borderRadius: '10px', border: '1px dashed #38bdf8' }}>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#38bdf8', marginBottom: '0.5rem' }}>
                      <i className="fa-solid fa-file-invoice-dollar"></i> Upload Proof of Downpayment (Required)
                    </label>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-light)', marginBottom: '0.8rem' }}>Please upload a screenshot or photo of your 15% downpayment receipt.</p>
                    <input type="file" accept="image/*" onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        try {
                          const url = await compressAndUploadImage(file, 'downpayments', 1000);
                          setDownpaymentProof(url);
                        } catch (err) {
                          alert(err instanceof Error ? err.message : 'Failed to upload downpayment proof.');
                          setDownpaymentProof(null);
                        }
                      } else {
                        setDownpaymentProof(null);
                      }
                    }} style={{ width: '100%', fontSize: '0.85rem' }} />
                    {downpaymentProof && (
                      <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#28a745', fontSize: '0.8rem', fontWeight: 600 }}>
                        <i className="fa-solid fa-check-circle"></i> Image uploaded successfully
                      </div>
                    )}
                  </div>
                )}

              {/* Order Total */}
              <div style={{
                background: 'rgba(255,255,255,0.03)', borderRadius: '10px', padding: '1rem 1.25rem',
                border: '1px solid var(--border-color)', marginBottom: '1.25rem',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.85rem', color: 'var(--text-light)' }}>
                  <span>{selectedItems.length} {selectedItems.length === 1 ? 'item' : 'items'} selected</span>
                  <span>₱{total.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.85rem', color: 'var(--text-light)' }}>
                  <span>Delivery</span>
                  <span style={{ color: '#28a745', fontWeight: 600 }}>FREE</span>
                </div>

                {(() => {
                  const acTotal = selectedItems.filter(item =>
                    (item.price && item.price >= 8000) ||
                    (item.category && (item.category.toLowerCase().includes('ac') || item.category.toLowerCase().includes('air'))) ||
                    (item.name && (item.name.toLowerCase().includes('inverter') || item.name.toLowerCase().includes('split') || item.name.toLowerCase().includes('conditioner') || item.name.toLowerCase().includes('aircon')))
                  ).reduce((acc, item) => acc + item.price * item.quantity, 0);
                  if (isNewCustomer && acTotal > 0) {
                    return (
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.85rem', color: '#38bdf8', fontWeight: 'bold' }}>
                        <span>15% Downpayment (First-time AC Buyer)</span>
                        <span>₱{(acTotal * 0.15).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                      </div>
                    );
                  }
                  return null;
                })()}

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem', marginTop: '0.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-dark)' }}>Total</span>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', fontWeight: 800, color: 'var(--accent-red)' }}>₱{total.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
              </div>

              {/* Confirm Button */}
              <button onClick={handleConfirmCheckout} disabled={isSubmitting} className="btn" style={{
                width: '100%', padding: '0.9rem', fontSize: '1rem', fontWeight: 700,
                background: isSubmitting ? '#94a3b8' : 'linear-gradient(135deg, #0284c7 0%, #38bdf8 100%)',
                color: '#ffffff',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                boxShadow: '0 8px 24px -6px rgba(2, 132, 199, 0.45)', cursor: isSubmitting ? 'not-allowed' : 'pointer',
              }}>
                {isSubmitting ? (
                  <><i className="fa-solid fa-spinner fa-spin"></i> Processing...</>
                ) : (
                  <><i className="fa-solid fa-lock"></i> Confirm &amp; Place Order</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <ReceiptModal
        isOpen={showReceiptModal}
        onClose={() => {
          setShowReceiptModal(false);
          router.push('/profile#tab-orders');
        }}
        receipt={checkoutReceipt}
      />
    </>
  );
}
