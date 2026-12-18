import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { getMyDemoResult } from "../../apiCall/demoApi"

// YOUR DEMO RESULT ON THE PROFILE (owner, Round 43) — the two careers the demo pointed to and its score, for any
// signed-in student, paid or not, while the demo is kept (30 days). Nothing shows when there's no demo.
function DemoResultCard() {
    const [demo, setDemo] = useState(null)

    useEffect(() => {
        getMyDemoResult()
            .then((response) => setDemo(response.data.data))
            .catch(() => setDemo(null))
    }, [])

    if (!demo || !(demo.careers || []).length) return null

    return (
        <section className="profile-demo" aria-label="Your demo result">
            <p className="profile-demo-eyebrow">Your demo result</p>
            <div className="profile-demo-body">
                <ol className="profile-demo-careers">
                    {demo.careers.map((career) => <li key={career.professionId}>{career.name}</li>)}
                </ol>
                {typeof demo.score === "number" && (
                    <p className="profile-demo-score"><strong>{demo.score}</strong> / 100 <span>on what you attempted</span></p>
                )}
            </div>
            <p className="profile-demo-more">Just 2 careers from 5 minutes — <Link to="/programs">see the full program →</Link></p>
        </section>
    )
}

export default DemoResultCard
