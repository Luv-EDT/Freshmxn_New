import { Link } from "react-router-dom"

// THE CALL TO ACTION (owner, Round 36) — a button to the program finder (/find-your-program), which asks what
// kind of help they need (lost or targeted) and shows the plans that fit, with prices from the server.
// Round 48 (owner): kept simple — the demo was a 5-minute glimpse, here's what more there is (no count of
// careers), one line for the lost and the nearly sure, and the button. It comes after the score.
function DemoPlans({ total }) {
    return (
        <section className="demo-plans demo-cta demo-offer" aria-label="What more there is in our program">
            <h2>That was a 5-minute glimpse of what we do!</h2>
            <p className="demo-offer-lead">Here's what more there is to it:</p>
            <ul className="demo-next-missed">
                <li><strong>Not just 2 careers</strong> — every career your story points to</li>
                <li><strong>3+ hours</strong> of in-depth career counselling</li>
                <li><strong>Mentorship</strong> from someone who has done it</li>
                <li><strong>A {total}-factor</strong> psychometric analysis, measured properly</li>
                <li><strong>A comparison</strong> of different careers, side by side</li>
                <li>…and much more</li>
            </ul>
            <p className="demo-offer-line">Completely confused and lost, or have some clarity but looking for the perfect direction? We'll show you how we can help you further — and help you choose the right program.</p>
            <Link to="/find-your-program" className="btn demo-programs-btn tap">Check out our programs →</Link>
        </section>
    )
}

export default DemoPlans
