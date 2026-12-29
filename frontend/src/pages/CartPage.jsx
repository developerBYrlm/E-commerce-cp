import { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Minus, Plus, ShoppingBag, Trash2, Truck, Store, MapPin, Phone, Clock, MessageSquare } from "lucide-react";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import api from "../api/client";
import { useAuth } from "../contexts/AuthContext";
import { useCart } from "../contexts/CartContext";
import { formatCurrency } from "../utils/currency";
import BangladeshPhoneInput from "../components/BangladeshPhoneInput";
import { formatBdPhone, isValidBdPhone } from "../../../shared/phoneUtils";
import { getImageUrl } from "../utils/imageUrl";

export default function CartPage() {
  const { user } = useAuth();
  const { items, subtotal, setQuantity, removeItem, clearCart } = useCart();
  const [fulfillment, setFulfillment] = useState("delivery");
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("Dhaka");
  const [district, setDistrict] = useState("Dhaka");
  const [subDistrict, setSubDistrict] = useState("");
  const [area, setArea] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const deliverySectionRef = useRef(null);
  const [highlightDelivery, setHighlightDelivery] = useState(false);

  useEffect(() => {
    if (searchParams.get("focus") === "delivery" && items.length > 0) {
      setFulfillment("delivery");
      setHighlightDelivery(true);
      const t1 = setTimeout(() => {
        deliverySectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 150);
      const t2 = setTimeout(() => setHighlightDelivery(false), 2400);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
    return undefined;
  }, [searchParams, items.length]);

  useEffect(() => {
    if (user) {
      if (user.district) {
        setDistrict(user.district);
        setCity(user.district);
      }
      if (user.subDistrict) setSubDistrict(user.subDistrict);
      if (user.area) setArea(user.area);
      if (user.address && !street) setStreet(user.address);
    }
  }, [user]);

  async function handleMessageShop(product) {
    if (!product) return;
    let ownerId = product.shop?.owner?._id || product.shop?.owner || product.owner?._id || product.owner;
    if (!ownerId && product._id) {
      try {
        const { data } = await api.get(`/products/${product._id}`);
        const fresh = data?.item;
        ownerId = fresh?.shop?.owner?._id || fresh?.shop?.owner || fresh?.owner?._id || fresh?.owner;
      } catch {
        // ignore lookup failure and fall through to friendly error
      }
    }
    if (!ownerId) {
      return toast.error("Shop owner information unavailable");
    }
    if (!user) {
      toast("Please log in to message the shop owner", { icon: "🔒" });
      navigate(`/login?redirect=${encodeURIComponent(`/messages?with=${ownerId}`)}`);
      return;
    }
    if (String(user.id || user._id) === String(ownerId)) {
      return toast.error("You own this shop");
    }
    navigate(`/messages?with=${ownerId}`);
  }

  async function checkout(event) {
    event.preventDefault();
    if (!user) return navigate("/login?redirect=/cart");
    if (!items.length || busy) return;
      if (fulfillment === "delivery" && (!street.trim() || (!city.trim() && !district.trim()))) {
        return toast.error("Enter your delivery address and district/city");
      }
      if (fulfillment === "delivery" && phone.trim() && !isValidBdPhone(phone)) {
        return toast.error("Enter 11 digits after +88 for delivery contact phone");
      }
      setBusy(true);
      try {
        const body = {
          items: items.map((line) => ({ product: line.product._id, quantity: line.quantity })),
          fulfillment,
          paymentMethod,
          ...(fulfillment === "delivery" ? {
            deliveryAddress: {
              street: street.trim(),
              city: (city.trim() || district.trim() || "Dhaka"),
              district: (district.trim() || city.trim() || "Dhaka"),
              subDistrict: subDistrict.trim(),
              area: area.trim(),
              phone: formatBdPhone(phone) || formatBdPhone(user?.phone) || "",
            },
          } : {}),
        };
        const { data } = await api.post("/orders", body);
        if (data.redirectUrl) {
          clearCart();
          window.location.assign(data.redirectUrl);
          return;
        }
        clearCart();
        await queryClient.invalidateQueries({ queryKey: ["/orders"] });
        toast.success(data.message || "Order placed successfully!");
        navigate("/dashboard");
      } catch (error) {
        toast.error(error.message);
      } finally {
        setBusy(false);
      }
    }

    if (user?.role === "admin" || user?.role === "owner") {
      const isAdminRole = user.role === "admin";
      return <section className="mx-auto max-w-3xl px-5 py-20 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-slate-100 text-forest"><ShoppingBag /></span>
        <h1 className="mt-5 text-2xl sm:text-3xl font-extrabold text-forest">
          {isAdminRole ? "Shopping cart disabled for Admin" : "Shopping cart disabled for Shop Owners"}
        </h1>
        <p className="mt-2 text-slate-500">
          {isAdminRole
            ? "Admin accounts manage and inspect platform listings rather than adding products or checking out."
            : "Shop Owner accounts manage stores, products, and orders rather than placing purchases from a seller profile."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/dashboard" className="btn rounded-full border-0 bg-forest text-white">
            {isAdminRole ? "Go to Admin Panel" : "Go to Owner Dashboard"}
          </Link>
          <Link to="/products" className="btn rounded-full border border-forest/20 bg-white text-forest">
            Browse products
          </Link>
        </div>
      </section>;
    }

    if (!items.length) {
      return <section className="mx-auto max-w-3xl px-5 py-20 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-lime/50 text-forest"><ShoppingBag /></span>
        <h1 className="mt-5 text-3xl font-extrabold text-forest">Your cart is ready for a local find.</h1>
        <p className="mt-2 text-slate-500">Add products from neighborhood shops and come back here to check out.</p>
        <Link to="/products" className="btn mt-6 rounded-full border-0 bg-forest text-white">Browse products</Link>
      </section>;
    }

    const shopIds = new Set(items.map((line) => line.product.shop?._id || line.product.shop));
    const primaryProduct = items[0]?.product;
    const primaryOwnerId = primaryProduct?.shop?.owner?._id || primaryProduct?.shop?.owner || primaryProduct?.owner?._id || primaryProduct?.owner;
    const isPrimaryOwnShop = Boolean(user && primaryOwnerId && String(user.id || user._id) === String(primaryOwnerId));
      return <main className="mx-auto grid max-w-7xl gap-5 sm:gap-8 px-4 py-6 sm:px-5 sm:py-10 lg:grid-cols-[1fr_390px] lg:px-8">
        <section className="min-w-0">
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[.18em] text-emerald-700">Your neighborhood basket</p>
          <h1 className="mt-1.5 sm:mt-2 text-2xl sm:text-3xl font-extrabold text-forest">Shopping cart</h1>
          {shopIds.size > 1 && <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Checkout is limited to one shop per order. Remove items from other shops to continue.</p>}
          <div className="mt-4 sm:mt-6 divide-y divide-slate-100 rounded-2xl sm:rounded-3xl bg-white px-3.5 sm:px-5 shadow-sm">
            {items.map(({ product, quantity }) => {
              const itemOwnerId = product.shop?.owner?._id || product.shop?.owner || product.owner?._id || product.owner;
              const isOwnLineShop = Boolean(user && itemOwnerId && String(user.id || user._id) === String(itemOwnerId));
              return (
                <article key={product._id} className="flex flex-wrap items-center gap-3 sm:gap-4 py-4 sm:py-5">
                  {product.images?.[0]
                    ? <img src={getImageUrl(product.images[0])} alt="" className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl object-cover" />
                    : <span className="grid h-16 w-16 sm:h-20 sm:w-20 place-items-center rounded-2xl bg-lime/40 text-forest"><ShoppingBag /></span>}
                  <div className="min-w-0 flex-1">
                    <Link to={`/products/${product._id}`} className="font-bold text-forest">{product.name}</Link>
                    <p className="mt-1 text-sm text-slate-500">{product.shop?.name || "Local shop"}</p>
                    <p className="mt-1 text-sm font-semibold">{formatCurrency(product.price * (1 - (product.discount || 0) / 100))}</p>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    {!isOwnLineShop && (
                      <button
                        type="button"
                        onClick={() => handleMessageShop(product)}
                        title={`Message ${product.shop?.name || "shop owner"}`}
                        aria-label={`Message ${product.shop?.name || "shop owner"}`}
                        className="grid h-8 w-8 place-items-center rounded-full border border-forest/15 bg-cream/80 text-forest shadow-2xs transition hover:bg-forest hover:text-white"
                      >
                        <MessageSquare size={14} />
                      </button>
                    )}
                    <button type="button" aria-label={`Decrease ${product.name} quantity`} onClick={() => setQuantity(product._id, quantity - 1)} className="btn btn-circle btn-sm"><Minus size={14} /></button>
                    <span className="w-6 text-center">{quantity}</span>
                    <button type="button" aria-label={`Increase ${product.name} quantity`} onClick={() => setQuantity(product._id, quantity + 1)} disabled={quantity >= 100} className="btn btn-circle btn-sm"><Plus size={14} /></button>
                    <button type="button" onClick={() => removeItem(product._id)} aria-label={`Remove ${product.name}`} className="btn btn-ghost btn-circle btn-sm text-red-600"><Trash2 size={16} /></button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
        <form
          ref={deliverySectionRef}
          id="delivery-section"
          onSubmit={checkout}
          className={`h-fit min-w-0 rounded-2xl sm:rounded-3xl bg-white p-4 sm:p-6 shadow-sm transition-all duration-300 ${
            highlightDelivery ? "ring-2 ring-emerald-500 shadow-lg shadow-emerald-500/15" : ""
          }`}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-forest">Order Checkout</h2>
              {primaryProduct && !isPrimaryOwnShop && (
                <button
                  type="button"
                  onClick={() => handleMessageShop(primaryProduct)}
                  className="btn btn-xs rounded-full border border-forest/20 bg-emerald-50 text-forest hover:bg-forest hover:text-white transition"
                >
                  <MessageSquare size={12} />
                  <span>Message Owner</span>
                </button>
              )}
            </div>

            {/* Price Summary */}
            <div className="mt-4 space-y-2 border-b border-slate-100 pb-4 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Products subtotal</span>
                <span className="font-semibold text-slate-800">{formatCurrency(subtotal)}</span>
              </div>
              {fulfillment === "delivery" && (
                <div className="flex items-center justify-between gap-2 text-slate-600">
                  <span className="flex items-center gap-1"><Truck size={14} className="text-forest" /> Delivery charge</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                    <Clock size={11} /> Pending
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between pt-2 text-base font-extrabold text-forest">
                <span>Total Payable</span>
                <div className="text-right">
                  <span className="text-emerald-700">{formatCurrency(subtotal)}</span>
                  {fulfillment === "delivery" && (
                    <span className="block text-[10px] font-semibold text-amber-700">
                      + Delivery fee set by shop owner
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Fulfillment Selection */}
            <fieldset className="mt-5 space-y-2">
              <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Fulfillment Method</legend>
              <div className="grid grid-cols-2 gap-2">
                <label className={`flex cursor-pointer items-center gap-2 rounded-2xl border p-3 text-xs font-semibold transition ${fulfillment === "delivery" ? "border-forest bg-forest/5 text-forest" : "border-slate-200 bg-white text-slate-700"}`}>
                  <input type="radio" name="fulfillment" value="delivery" checked={fulfillment === "delivery"} onChange={() => setFulfillment("delivery")} className="radio radio-xs radio-success" />
                  <Truck size={15} /> Delivery
                </label>
                <label className={`flex cursor-pointer items-center gap-2 rounded-2xl border p-3 text-xs font-semibold transition ${fulfillment === "pickup" ? "border-forest bg-forest/5 text-forest" : "border-slate-200 bg-white text-slate-700"}`}>
                  <input type="radio" name="fulfillment" value="pickup" checked={fulfillment === "pickup"} onChange={() => setFulfillment("pickup")} className="radio radio-xs radio-success" />
                  <Store size={15} /> Shop Pickup
                </label>
              </div>
            </fieldset>

              {/* Delivery Location Form (Delivery Charge is set by Shop Owner after order) */}
              {fulfillment === "delivery" && (
                <div className="mt-5 space-y-3">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/75 p-3 text-[11px] leading-relaxed text-amber-900">
                    <strong>ডেলিভারি চার্জ পেন্ডিং থাকবে:</strong> আপনার লোকেশন ও পণ্য অনুযায়ী শপ ওনার ডেলিভারি চার্জ নির্ধারণ করবেন এবং অতিরিক্ত কোনো চার্জ হলে তার কারণ (Remark) লিখে দেবেন।
                  </div>

                  {/* Delivery Address Form */}
                  <div className="mt-3 space-y-2.5 rounded-2xl bg-slate-50/70 p-3.5 border border-slate-200/80">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-forest flex items-center gap-1">
                      <MapPin size={12} /> Delivery Destination Details
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        required
                        value={district}
                        onChange={(event) => { setDistrict(event.target.value); setCity(event.target.value); }}
                        maxLength={100}
                        placeholder="District (e.g. Dhaka)"
                        className="input input-bordered input-sm w-full rounded-xl bg-white text-xs"
                      />
                      <input
                        value={subDistrict}
                        onChange={(event) => setSubDistrict(event.target.value)}
                        maxLength={100}
                        placeholder="Upazila / Thana (e.g. Mirpur)"
                        className="input input-bordered input-sm w-full rounded-xl bg-white text-xs"
                      />
                    </div>
                    <input
                      value={area}
                      onChange={(event) => setArea(event.target.value)}
                      maxLength={150}
                      placeholder="Area / Neighborhood / Elaka (e.g. Section-10)"
                      className="input input-bordered input-sm w-full rounded-xl bg-white text-xs"
                    />
                    <input
                      required
                      value={street}
                      onChange={(event) => setStreet(event.target.value)}
                      maxLength={200}
                      placeholder="Street / House & Road Address *"
                      className="input input-bordered input-sm w-full rounded-xl bg-white text-xs"
                    />
                    <BangladeshPhoneInput
                      value={phone}
                      onChange={setPhone}
                      size="sm"
                      placeholder=""
                    />
                  </div>
                </div>
              )}

              {/* Payment Selection */}
              <div className="mt-5 rounded-2xl bg-cream/70 p-4 border border-amber-100">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-forest">Payment method</p>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input type="radio" name="payment" value="cod" checked={paymentMethod === "cod"} onChange={() => setPaymentMethod("cod")} className="radio radio-xs radio-success" />
                  <span className="font-semibold text-slate-800">Cash on delivery or pickup</span>
                </label>
                <label className="mt-2.5 flex items-center gap-2 text-xs cursor-pointer">
                  <input type="radio" name="payment" value="bkash" checked={paymentMethod === "bkash"} onChange={() => setPaymentMethod("bkash")} className="radio radio-xs radio-success" />
                  <span className="font-semibold text-slate-800">Pay securely with bKash</span>
                </label>
              </div>

                <button type="submit" disabled={busy || shopIds.size > 1} className="btn mt-5 w-full rounded-xl border-0 bg-forest text-white hover:bg-forest/90">
                  {busy ? <span className="loading loading-spinner loading-sm" /> : paymentMethod === "bkash" ? `Pay Products Subtotal with bKash · ${formatCurrency(subtotal)}` : `Place Order · ${formatCurrency(subtotal)}`}
                </button>
              </form>
            </main>;
}
