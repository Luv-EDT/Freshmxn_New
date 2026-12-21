import { Link } from "react-router-dom"

// HOW CAN WE HELP YOU? (owner, Round 36) — one question and a button to the program finder
// (/find-your-program), which asks what kind of help they need (lost or targeted) and shows the plans that
// fit, with prices from the server.
// Round 47 (owner): it comes right after the careers, before the psychometric snapshot, and carries what
// the demo missed in four short tiles — the gap between a 5-minute glimpse and the full journey.
function DemoPlans({ measured, total, pointedTo }) {
    const careers = typeof pointedTo === "number" && pointedTo > 2 ? `${pointedTo} careers` : "Every career"
    return (
        <section className="demo-plans demo-cta demo-offer" aria-label="How can we help you in our program?">
            <p className="demo-offer-kicker">That was a 5-minute glimpse</p>
            <h2>How can we help you in our program?</h2>
            <ul className="demo-next-missed">
                <li><strong>{careers}</strong><span>your story points to, ranked — not just 2</span></li>
                <li><strong>3+ hours</strong><span>of counselling across 4 stages of your life</span></li>
                <li><strong>All {total} factors</strong><span>measured properly — not {measured}, partly</span></li>
                <li><strong>A mentor</strong><span>who does the work, one to one</span></li>
            </ul>
            <p className="demo-offer-line">Lost, or know exactly what you want? We'll show you the help that fits.</p>
            <Link to="/find-your-program" className="btn demo-programs-btn tap">Check out our programs →</Link>
        </section>
    )
}

export default DemoPlans
