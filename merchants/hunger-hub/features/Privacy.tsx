export default function Privacy() {
  return (
    <article className="prose mx-auto max-w-2xl px-4 text-[15px] leading-relaxed">
      <h1 className="h-display text-4xl">Privacy</h1>
      <p className="mt-4">This site lets you browse The Hunger Hub's menu, keep a personal food list, and optionally get help writing a review. No account is needed.</p>
      <h2 className="mt-6 text-lg font-bold">What stays on your phone</h2>
      <p>Your language choice, menu view and Food Tray are saved only in your browser's local storage. The tray is never sent to the restaurant and is not an order.</p>
      <h2 className="mt-6 text-lg font-bold">Review helper</h2>
      <p>If AI polishing is available, the options you pick and any note you type are sent to our server and an AI provider (Groq) only to write your draft. We don't store your draft. You decide what — if anything — you post on Google; we never post for you and never see your star rating.</p>
      <h2 className="mt-6 text-lg font-bold">Private feedback</h2>
      <p>If you choose to send private feedback, it goes to the restaurant team only. Don't include personal contact details unless you want a reply.</p>
      <h2 className="mt-6 text-lg font-bold">Analytics</h2>
      <p>No third-party ad trackers or fingerprinting are used.</p>
      <p className="mt-8 text-sm text-brown">Powered by OneScan360 · onescan360@gmail.com</p>
    </article>
  );
}
