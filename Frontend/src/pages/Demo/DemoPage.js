import { useCallback, useEffect, useState } from "react"
import { message, Modal } from "antd"
import { Link } from "react-router-dom"
import { useDispatch } from "react-redux"
import { setUser } from "../../store/userSlice"
import logo from "../../assets/brand/logo.png"
import PublicFooter from "../Public/PublicFooter"
import TurnstileBox, { turnstileOn } from "../TurnstileBox"
import DemoResume from "./DemoResume"
import DemoPulls, { MAX_THINGS } from "./DemoPulls"
import DemoStuck from "./DemoStuck"
import DemoMi from "./DemoMi"
import DemoSart from "./DemoSart"
import DemoPuzzles from "./DemoPuzzles"
import DemoResult from "./DemoResult"
import DemoAccount from "./DemoAccount"
import DemoProgress from "./DemoProgress"
import { getCurrentUser } from "../../apiCall/userApi"
import { startDemo, getDemoState, saveDemoInterests, saveDemoTests, loadDemoResult } from "../../apiCall/demoApi"

// "TRY A FREE DEMO" (owner, Rounds 32-33, 36-37) — /try-demo, about 5 minutes. A first name and where they are
// now; a résumé if they have one (its own page, Round 37); their story across three timelines and what stuck; seven statements, a 90-second focus game and four
// puzzles; then (Round 36, owner) an account — sign up with an emailed code, or log in — and the result: two
// careers from the real engines, what the full program adds and the programs.
// Round 42 (owner): every question is a flashcard, one at a time, under one two-part progress bar; the
// account step can use Google, and the result is fetched after the sign-in (no refresh needed).
// Round 43 (owner): full screen — only the logo up top (it leads home), a darker stage; a consent tick on the
// first page; a popup between the counselling and the mini psychometric test.
//
// The demo runs on its own routes (/demo) and its own data; only the account step (DemoAccount →
// /demoAccount) makes an account, and they leave the demo logged in. The demo's token
// lives in this tab (sessionStorage), so a refresh carries on where it was; where they are now stays in the
// tab too, and reaches the server only with the email (owner).
const TOKEN_KEY = "freshmxnDemoToken"
const STAGE_KEY = "freshmxnDemoStage"
const read = (key) => {
    try { return sessionStorage.getItem(key) } catch (error) { return null }
}
const keep = (key, value) => {
    try { sessionStorage.setItem(key, value) } catch (error) { /* a private window — the demo still runs */ }
}

// Round 42 (owner): one progress bar in two parts — Virtual career counselling (the three story cards, then
// one "has it lasted?" card per thing they did or do) and the Psychometric test (7 statements, the focus
// game, 4 puzzles) — with how many items are left. It replaced the three stage chips.
const COUNSELLING_STEPS = ["resume", "pulls", "stuck"]
const ASSESSMENT_STEPS = ["mi", "sart", "puzzles"]
const STORY_CARDS = 3
const TEST_ITEMS = { mi: 7, sart: 1, puzzles: 4 }
const TEST_TOTAL = TEST_ITEMS.mi + TEST_ITEMS.sart + TEST_ITEMS.puzzles

const STAGE_OPTIONS = [
    { value: "class9_10", label: "School — Class 9–10" },
    { value: "class11_12", label: "School — Class 11–12" },
    { value: "college", label: "College" },
    { value: "early_professional", label: "Working — early professional" },
]

const readStage = () => {
    try { return JSON.parse(read(STAGE_KEY)) || { journey: "", years: "" } } catch (error) { return { journey: "", years: "" } }
}

// the email, checked as they type (owner, Round 33): a proper address, and a nudge on the common typos
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i
const DOMAIN_FIXES = { "gmail.con": "gmail.com", "gmail.co": "gmail.com", "gmial.com": "gmail.com", "gmal.com": "gmail.com", "gamil.com": "gmail.com", "yahoo.con": "yahoo.com", "yaho.com": "yahoo.com", "hotmail.con": "hotmail.com", "outlook.con": "outlook.com", "rediffmail.con": "rediffmail.com" }
const emailCheck = (value) => {
    const email = String(value || "").trim().toLowerCase()
    if (!email) return { ok: false, message: "" }
    const domain = email.split("@")[1] || ""
    if (DOMAIN_FIXES[domain]) return { ok: false, message: `Did you mean ${email.split("@")[0]}@${DOMAIN_FIXES[domain]}?`, fix: `${email.split("@")[0]}@${DOMAIN_FIXES[domain]}` }
    if (!EMAIL_SHAPE.test(email)) return { ok: false, message: "That doesn't look like a full email yet — e.g. you@gmail.com" }
    return { ok: true, message: "" }
}

function DemoPage() {
    const dispatch = useDispatch()
    const [step, setStep] = useState("loading")
    const [token, setToken] = useState(read(TOKEN_KEY))
    const [name, setName] = useState("")
    const [stage, setStage] = useState(readStage)
    const [captcha, setCaptcha] = useState({ token: "", reset: 0 })
    const [interests, setInterests] = useState({ draws: [], aspiration: null, stuck: [] })
    const [mi, setMi] = useState({})
    const [sart, setSart] = useState([])
    const [result, setResult] = useState(null)
    const [busy, setBusy] = useState(false)
    const [card, setCard] = useState(0)                 // the card shown within the current step
    const [storyCount, setStoryCount] = useState(0)     // past + present things, one "has it lasted?" card each
    const [pullsStart, setPullsStart] = useState(0)
    const [gate, setGate] = useState({ mode: "form", note: "" })
    const [consent, setConsent] = useState(false)
    const [toTest, setToTest] = useState(false)       // the "your answers are saved" popup

    // a refresh carries on where it was (the three tasks restart together if one was cut short)
    useEffect(() => {
        const resume = async () => {
            // back from Google (Round 42): the session pass is in the address — take it, clear it, and finish
            const back = new URLSearchParams(window.location.hash.slice(1))
            if (back.get("token") || back.get("error")) window.history.replaceState(null, "", window.location.pathname)
            if (back.get("token")) {
                try { localStorage.setItem("token", back.get("token")) } catch (error) { /* a private window */ }
                const me = await getCurrentUser()
                if (me && me.data && me.data.userData) dispatch(setUser({ user: me.data.userData }))
                setGate({ mode: "finishing", note: "" })
            } else if (back.get("error")) {
                setGate({ mode: "form", note: back.get("error") })
            }
            if (!token) return setStep("start")
            try {
                const state = (await getDemoState(token)).data.data
                setName(state.name)
                if (state.interests) setInterests(state.interests)
                if (state.hasResult) {
                    setResult((await loadDemoResult(token)).data.data)
                    return setStep("result")
                }
                if (state.tested) return setStep("gate")
                if (state.status === "interests") return setStep("mi")
                return setStep("pulls")
            } catch (error) {
                setToken(null)
                return setStep("start")
            }
        }
        resume()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // each card step reports its card as it opens (a child's effect runs before this page's)
    useEffect(() => { window.scrollTo(0, 0) }, [step, card])
    useEffect(() => {
        setStoryCount((interests.draws || []).filter((draw) => draw.when !== "future").length)
    }, [interests.draws])

    const run = async (work) => {
        setBusy(true)
        try {
            await work()
        } catch (error) {
            message.error(error.response?.data?.message || "Something went wrong — please try again")
        } finally {
            setBusy(false)
        }
    }

    const start = () => run(async () => {
        try {
            const response = await startDemo({ name, consent, turnstileToken: captcha.token })
            keep(TOKEN_KEY, response.data.data.token)
            keep(STAGE_KEY, JSON.stringify(stage))
            setToken(response.data.data.token)
            setName(response.data.data.name)
            setStep("resume")
        } catch (error) {
            setCaptcha({ token: "", reset: captcha.reset + 1 })
            throw error
        }
    })

    // what the résumé found goes into the past and present boxes of the next page (no repeats, 12 at most)
    const addFromResume = (found) => {
        const draws = [...interests.draws]
        let added = 0
        ;["past", "present"].forEach((when) => {
            ;((found || {})[when] || []).forEach((text) => {
                if (draws.length >= MAX_THINGS || draws.some((draw) => draw.text.toLowerCase() === text.toLowerCase())) return
                draws.push({ text, when })
                added += 1
            })
        })
        setInterests({ ...interests, draws })
        return added
    }

    const savePulls = ({ draws, aspiration }) => {
        setInterests({ ...interests, draws, aspiration: aspiration && aspiration.text.trim() ? { text: aspiration.text.trim(), professionId: aspiration.professionId } : null })
        setStep("stuck")
    }

    const saveStuck = (stuck) => run(async () => {
        const next = { ...interests, stuck }
        await saveDemoInterests({ token, ...next })
        setInterests(next)
        setToTest(true)
    })

    const saveTests = (puzzles) => run(async () => {
        await saveDemoTests({ token, mi, sart, puzzles })
        setStep("gate")
    })

    // Round 36: the account step signs them in — they carry on logged in. Round 42: the result comes after,
    // on its own (DemoAccount fetches it, retrying if the wait is cut short)
    const signedIn = ({ token: session, userData }) => {
        if (session) {
            try { localStorage.setItem("token", session) } catch (error) { /* a private window — they log in again later */ }
        }
        if (userData) dispatch(setUser({ user: userData }))
    }
    const accountDone = (shown) => {
        setResult(shown)
        setStep("result")
    }

    const onCaptcha = useCallback((value) => setCaptcha((current) => ({ ...current, token: value })), [])
    const onCard = useCallback((index) => setCard(index), [])
    const onPullsCard = useCallback((index, things) => {
        setCard(index)
        setStoryCount(things)
    }, [])

    // where they are, for the progress bar
    const counsellingTotal = STORY_CARDS + storyCount
    const counsellingDone = step === "pulls" ? card : step === "stuck" ? STORY_CARDS + card : COUNSELLING_STEPS.includes(step) ? 0 : counsellingTotal
    const testDone = step === "mi" ? card : step === "sart" ? TEST_ITEMS.mi : step === "puzzles" ? TEST_ITEMS.mi + TEST_ITEMS.sart + card : ASSESSMENT_STEPS.includes(step) || COUNSELLING_STEPS.includes(step) ? 0 : TEST_TOTAL
    const showProgress = COUNSELLING_STEPS.includes(step) || ASSESSMENT_STEPS.includes(step)
    const stageReady = stage.journey && (stage.journey !== "early_professional" || String(stage.years).trim() !== "")

    return (
        // a dark stage (owner, Rounds 33 and 43): navy edge to edge, with the question and career cards light
        <div className="demo-shell">
            {/* full screen (owner, Round 43): no site menu — only the logo, which leads home */}
            <header className="demo-topbar">
                <Link to="/" aria-label="Leave the demo — back to Freshmxn"><img src={logo} alt="Freshmxn" height="34" className="demo-logo" /></Link>
            </header>
            <main className="page demo-page">
                {showProgress && (
                    <DemoProgress parts={[
                        { label: "Virtual career counselling", done: counsellingDone, total: counsellingTotal },
                        { label: "Mini psychometric test", done: testDone, total: TEST_TOTAL },
                    ]} />
                )}
                {ASSESSMENT_STEPS.includes(step) && <p className="demo-banner">A taste of 10 of our 31 factors — each only partly measured.</p>}

                {step === "loading" && <p>Loading…</p>}

                {step === "start" && (
                    <section className="demo-step">
                        <span className="eyebrow">FREE DEMO</span>
                        <h1>Five minutes to a glimpse of your careers</h1>
                        <p className="demo-lead">
                            Tell us a little of your story, play three short games, and see two careers your answers point
                            to — from the same engine as the full program.
                        </p>
                        <label className="demo-label" htmlFor="demo-name">Your first name</label>
                        <input id="demo-name" className="demo-input" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} placeholder="e.g. Asha" />

                        <p className="demo-label">Where are you now?</p>
                        <div className="demo-chips" role="radiogroup" aria-label="Where are you now?">
                            {/* Round 36 (owner): this is their category too — it decides what the site shows them */}
                            {STAGE_OPTIONS.map((option) => (
                                <button
                                    type="button"
                                    key={option.value}
                                    role="radio"
                                    aria-checked={stage.journey === option.value}
                                    className={`demo-chip${stage.journey === option.value ? " is-on" : ""}`}
                                    onClick={() => setStage({ ...stage, journey: option.value })}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                        {stage.journey === "early_professional" && (
                            <>
                                <label className="demo-label" htmlFor="demo-years">Years of work experience</label>
                                <input id="demo-years" type="number" min="0" max="45" className="demo-input demo-input-short" value={stage.years} onChange={(event) => setStage({ ...stage, years: event.target.value })} />
                            </>
                        )}

                        {/* Round 43 (owner): their agreement to share what they tell us, before anything is sent */}
                        <label className="consent-check demo-consent demo-start-consent">
                            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
                            <span>I agree to share my answers with Freshmxn so it can work out my result — see the <Link to="/privacy" target="_blank">Privacy Policy</Link>.</span>
                        </label>
                        <TurnstileBox onToken={onCaptcha} resetKey={captcha.reset} />
                        <button type="button" className="btn btn-primary tap" disabled={busy || !consent || name.trim().length < 2 || !stageReady || (turnstileOn && !captcha.token)} onClick={start}>
                            {busy ? "Starting…" : "Start"}
                        </button>
                    </section>
                )}

                {step === "resume" && <DemoResume token={token} onFound={addFromResume} onNext={() => setStep("pulls")} />}
                {step === "pulls" && <DemoPulls initial={interests} onNext={savePulls} busy={busy} startCard={pullsStart} onCard={onPullsCard} />}
                {step === "stuck" && <DemoStuck draws={interests.draws} initial={interests.stuck} onNext={saveStuck} onBack={() => { setPullsStart(STORY_CARDS - 1); setStep("pulls") }} busy={busy} onCard={onCard} />}
                {step === "mi" && <DemoMi answers={mi} onChange={setMi} onNext={() => setStep("sart")} onCard={onCard} />}
                {step === "sart" && <DemoSart onDone={(rows) => { setSart(rows); setStep("puzzles") }} />}
                {step === "puzzles" && (busy ? <p className="demo-hint">Saving…</p> : <DemoPuzzles token={token} onDone={saveTests} onCard={onCard} />)}

                {step === "gate" && <section className="demo-step"><DemoAccount token={token} name={name} stage={stage} onDone={accountDone} onSignedIn={signedIn} emailCheck={emailCheck} startMode={gate.mode} startNote={gate.note} /></section>}

                {step === "result" && result && <DemoResult result={result} />}

                <Modal
                    open={toTest}
                    title="Your answers are saved ✓"
                    okText="Start the test"
                    cancelButtonProps={{ style: { display: "none" } }}
                    closable={false}
                    maskClosable={false}
                    onOk={() => { setToTest(false); setStep("mi") }}
                    centered
                >
                    <p>Virtual career counselling is done. Next, a <strong>mini psychometric test</strong>: 7 quick statements, a 90-second focus game and 4 puzzles — about 4 minutes.</p>
                </Modal>
            </main>
            {/* no footer while the demo is going on — only once the result is shown (owner, Round 33) */}
            {step === "result" && <PublicFooter />}
        </div>
    )
}

export default DemoPage
