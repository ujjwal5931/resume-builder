import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Check, Crown } from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import Spinner from "../components/Spinner.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage } from "../util/helper";
import { useAppContext } from "../context/AppContext";

const FREE = ["Classic and Sidebar layouts", "Up to 50 resumes", "ATS check and job matching", "PDF and Word download, email and share link", "Job tracker, cover letters and interview practice"];
const PREMIUM = ["Everything in Free", "Modern, Minimal and Executive layouts", "More AI requests a day", "Pay once, keep it forever"];

const RAZORPAY_KEY = import.meta.env.VITE_RAZORPAY_KEY_ID || "";

// Razorpay checkout
const Pricing = () => {
  const { user, refreshUser } = useAppContext();
  const [processing, setProcessing] = useState(false);
  const [payments, setPayments] = useState([]);
  const isPremium = user?.subscriptionPlan === "premium";
  const testMode = RAZORPAY_KEY.startsWith("rzp_test_");

  const loadPayments = () => {
    axiosInstance
      .get(API_PATHS.PAYMENT.HISTORY)
      .then((res) => setPayments(res.data.filter((p) => p.status === "paid")))
      .catch(() => setPayments([]));
  };

  useEffect(() => {
    loadPayments();
  }, []);

  const handleUpgrade = async () => {
    if (!window.Razorpay) {
      toast.error("The payment window didn't load. Check your connection and reload the page.");
      return;
    }
    setProcessing(true);
    try {
      // 1) Our backend creates a Razorpay order (the secret key never reaches the browser)
      const orderRes = await axiosInstance.post(API_PATHS.PAYMENT.CREATE_ORDER, { planType: "premium" });
      const { orderId, amount, currency, keyId } = orderRes.data;

      // 2) Razorpay's checkout window
      const razorpay = new window.Razorpay({
        key: RAZORPAY_KEY || keyId,
        amount,
        currency,
        name: "Resume Builder",
        description: "Premium: all five layouts",
        order_id: orderId,
        prefill: { name: user.name, email: user.email },
        theme: { color: "#14213D" },
        handler: async (response) => {
          // 3) Our backend checks Razorpay's signature before upgrading the account
          try {
            await axiosInstance.post(API_PATHS.PAYMENT.VERIFY, response);
            toast.success("Payment received. Premium is on.");
            await refreshUser();
            loadPayments();
          } catch (err) {
            toast.error(getErrorMessage(err, "We couldn't confirm the payment. Contact support if money was taken."));
          } finally {
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: () => {
            toast("Payment cancelled. You weren't charged.");
            setProcessing(false);
          },
        },
      });
      razorpay.on("payment.failed", (resp) => {
        toast.error(resp.error?.description || "The payment failed. You weren't charged.");
        setProcessing(false);
      });
      razorpay.open();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't start the payment"));
      setProcessing(false);
    }
  };

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-[920px] mx-auto px-4 md:px-6 py-12">
        <p className="eyebrow">{isPremium ? "Billing" : "Pricing"}</p>
        <h1 className="mt-2 text-[40px] md:text-[52px] font-extrabold leading-[1.02] tracking-[-0.02em]">
          {isPremium ? <>Plan and <span className="accent font-normal text-[1.1em]">billing</span></> : <>Unlock <span className="accent font-normal text-[1.1em]">every</span> layout</>}
        </h1>
        <p className="text-ink-soft mt-2 text-[18px]">
          {isPremium ? "You have Premium. Thanks for supporting the project." : "One payment of ₹999. No subscription, nothing renews."}
        </p>

        <div className="mt-10 grid md:grid-cols-2 gap-6">
          <section className="panel !rounded-3xl p-8">
            <h2 className="text-[22px] font-bold">Free</h2>
            <p className="font-display text-[52px] font-extrabold leading-none mt-3">₹0</p>
            <ul className="mt-5 space-y-2.5">
              {FREE.map((f) => (
                <li key={f} className="flex gap-2"><Check size={18} className="text-ok mt-0.5 shrink-0" aria-hidden="true" />{f}</li>
              ))}
            </ul>
            <p className="mt-7 text-pencil font-semibold">{isPremium ? "Included" : "Your current plan"}</p>
          </section>

          <section className="relative overflow-hidden rounded-3xl bg-ink text-white p-8 shadow-[0_30px_60px_-30px_rgba(20,33,61,0.8)]">
            <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-highlight/10 blur-3xl" />
            <h2 className="relative text-[22px] font-bold flex items-center gap-2"><Crown size={20} className="text-highlight" /> Premium</h2>
            <p className="relative font-display text-[52px] font-extrabold leading-none mt-3">
              <span className="text-highlight">₹999</span> <span className="text-[17px] font-sans font-normal text-white/60">once</span>
            </p>
            <ul className="relative mt-5 space-y-2.5 text-white/85">
              {PREMIUM.map((f) => (
                <li key={f} className="flex gap-2"><Check size={18} className="text-highlight mt-0.5 shrink-0" aria-hidden="true" />{f}</li>
              ))}
            </ul>
            {isPremium ? (
              <p className="relative mt-7 font-semibold text-highlight">Active on your account</p>
            ) : (
              <button className="relative btn btn-highlight !rounded-full w-full mt-7 !py-3" onClick={handleUpgrade} disabled={processing}>
                {processing && <Spinner size={16} label="Opening payment" />}
                Pay ₹999 and unlock
              </button>
            )}
          </section>
        </div>

        {payments.length > 0 && (
          <section className="mt-12">
            <h2 className="text-[22px] font-bold mb-4">Billing history</h2>
            <div className="panel !rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-[15px]">
                <thead className="text-pencil border-b border-rule">
                  <tr>
                    <th className="font-semibold px-5 py-3">Date</th>
                    <th className="font-semibold px-5 py-3">Plan</th>
                    <th className="font-semibold px-5 py-3">Amount</th>
                    <th className="font-semibold px-5 py-3">Payment ID</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id} className="border-b border-rule last:border-0">
                      <td className="px-5 py-3">{p.createdAt ? new Date(p.createdAt).toLocaleDateString() : ""}</td>
                      <td className="px-5 py-3 capitalize">{p.planType}</td>
                      <td className="px-5 py-3 tabular-nums">₹{(p.amount / 100).toFixed(2)}</td>
                      <td className="px-5 py-3 font-mono text-[13px]">{p.razorpayPaymentId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {testMode && !isPremium && (
          <section className="mt-10 border-l-4 border-highlight bg-paper rounded-r-lg p-5 text-[15px]">
            <h2 className="font-bold">Test mode: no real money is charged</h2>
            <p className="mt-1 text-ink-soft">
              Card <span className="font-mono">4100 2800 0000 1007</span> with any future expiry and any CVV, then any 4 to 10 digit OTP.
              Or choose Netbanking, pick any bank and click Success.
            </p>
          </section>
        )}
      </main>
    </div>
  );
};

export default Pricing;
