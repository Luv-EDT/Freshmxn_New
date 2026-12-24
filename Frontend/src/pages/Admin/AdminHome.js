import { useState, useEffect } from "react"
import { Tabs, Badge } from "antd"
import { Link } from "react-router-dom"
import Navbar from "../Navbar"
import LogoutButton from "../LogoutButton"
import RefundRequestsList from "./RefundRequestsList"
import StudentsList from "./StudentsList"
import FinancialAidList from "./FinancialAidList"
import CouponsList from "./CouponsList"
import AssessmentIssuesList from "./AssessmentIssuesList"
import FollowUpsList from "./FollowUpsList"
import DataUpdatesList from "./DataUpdatesList"
import EmergingCareersList from "./EmergingCareersList"
import TrendReportsList from "./TrendReportsList"
import ActivityMatchesList from "./ActivityMatchesList"
import StudyAbroadList from "./StudyAbroadList"
import CareerHelpList from "./CareerHelpList"
import RelatedCareersList from "./RelatedCareersList"
import AiUsageCard from "./AiUsageCard"
import { getAllIssuesForAdmin } from "../../apiCall/assessmentIssuesApi"

function AdminHome() {
    // One version counter that every student-facing tab both bumps and watches. antd keeps a tab
    // mounted once visited, so without this a tab would keep showing whatever it fetched when it
    // was opened — which is why editing a student used to update Students but nothing else.
    // Coupons is left out: a coupon change doesn't alter student data.
    const [dataVersion, setDataVersion] = useState(0)
    const handleDataChanged = () => setDataVersion((prev) => prev + 1)

    // the open-issues count rides on the tab label, so a broken test is visible without opening it
    const [openIssues, setOpenIssues] = useState(0)
    useEffect(() => {
        getAllIssuesForAdmin()
            .then((response) => setOpenIssues(response.data.data.openCount))
            .catch(() => setOpenIssues(0))
    }, [dataVersion])

    // Round 35 (owner): "Access requests" is gone — every payment goes through Razorpay and a ₹0 plan is
    // given at once (/payments/claimFree); a free plan by hand is Students → Give free access
    const items = [
        {
            key: "refundRequests",
            label: "Refund Requests",
            children: <RefundRequestsList dataVersion={dataVersion} onDataChanged={handleDataChanged} />,
        },
        {
            key: "financialAid",
            label: "Financial Aid",
            children: <FinancialAidList dataVersion={dataVersion} onDataChanged={handleDataChanged} />,
        },
        {
            key: "students",
            label: "Students",
            children: <StudentsList dataVersion={dataVersion} onDataChanged={handleDataChanged} />,
        },
        {
            key: "assessmentIssues",
            label: <Badge count={openIssues} size="small" offset={[8, -2]}>Assessment issues</Badge>,
            children: <AssessmentIssuesList dataVersion={dataVersion} onDataChanged={handleDataChanged} onOpenCount={setOpenIssues} />,
        },
        {
            key: "followUps",
            label: "Follow-ups",
            children: <FollowUpsList dataVersion={dataVersion} />,
        },
        {
            key: "dataUpdates",
            label: "Data updates",
            children: <DataUpdatesList />,
        },
        {
            key: "emergingCareers",
            label: "Emerging careers",
            children: <EmergingCareersList />,
        },
        {
            // Round 50 (owner): the monthly trends report written in Claude, uploaded for the scout
            key: "trendReports",
            label: "Trends reports",
            children: <TrendReportsList />,
        },
        {
            key: "activityMatches",
            label: "Activity matches",
            children: <ActivityMatchesList />,
        },
        {
            key: "studyAbroad",
            label: "Study abroad",
            children: <StudyAbroadList />,
        },
        {
            key: "careerHelp",
            label: "Help waitlist",
            children: <CareerHelpList />,
        },
        {
            key: "relatedCareers",
            label: "Related careers",
            children: <RelatedCareersList />,
        },
        {
            key: "coupons",
            label: "Coupons",
            children: <CouponsList />,
        },
    ]

    return (
        <div>
            <Navbar />
            <div className="page">
                <h2>Admin</h2>
                <LogoutButton />
                {/* Round 34 (owner): all mentor work — matches, mentors, payouts, feedback — on its own page */}
                <p><Link to="/admin/mentors" className="btn btn-primary tap">Mentors section →</Link></p>
                <AiUsageCard />
                <Tabs className="admin-tabs" items={items} />
            </div>
        </div>
    )
}

export default AdminHome
