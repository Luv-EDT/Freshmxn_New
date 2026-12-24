import { useState, useEffect, useCallback } from "react"
import { Table, Button, DatePicker, Upload, Tag, Popconfirm, Typography, message } from "antd"
import dayjs from "dayjs"
import { listTrendReportsForAdmin, uploadTrendReportForAdmin, getTrendReportFileForAdmin, readTrendReportForAdmin, deleteTrendReportForAdmin } from "../../apiCall/dataUpdatesApi"

// THE OWNER'S MONTHLY TRENDS REPORTS (owner, Round 50). The owner writes a "what's in demand, and why" report
// each month in a separate Claude chat and uploads it here. The roles it names are read once and become one
// more source for the careers scout ("Trends report" in Emerging careers). Nothing reaches students from here.
const TYPES = {
    "application/pdf": "PDF",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
    "text/plain": "Text",
    "text/markdown": "Text",
}
const MAX_BYTES = 5 * 1024 * 1024

const toBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
})

function TrendReportsList() {
    const [reports, setReports] = useState([])
    const [loading, setLoading] = useState(false)
    const [month, setMonth] = useState(dayjs())
    const [uploading, setUploading] = useState(false)
    const [busyId, setBusyId] = useState(null)

    const fetchAll = useCallback(async () => {
        try {
            setLoading(true)
            const response = await listTrendReportsForAdmin()
            setReports(response.data.data)
        } catch (error) {
            message.error("Failed to fetch the trends reports")
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchAll()
    }, [fetchAll])

    const upload = async (file) => {
        const contentType = file.type || (file.name.endsWith(".md") ? "text/markdown" : "")
        if (!TYPES[contentType]) {
            message.error("Please upload a PDF, a Word file (.docx) or a text file")
            return false
        }
        if (file.size > MAX_BYTES) {
            message.error("That file is over 5 MB")
            return false
        }
        try {
            setUploading(true)
            const data = await toBase64(file)
            const response = await uploadTrendReportForAdmin({ month: month.format("YYYY-MM"), fileName: file.name, contentType, data })
            message.success(response.data.message)
            fetchAll()
        } catch (error) {
            message.error(error.response?.data?.message || "Failed to upload the report")
        } finally {
            setUploading(false)
        }
        return false
    }

    const open = async (record) => {
        try {
            setBusyId(record._id)
            const response = await getTrendReportFileForAdmin(record._id)
            const { fileName, contentType, data } = response.data.data
            const link = document.createElement("a")
            link.href = `data:${contentType};base64,${data}`
            link.download = fileName || `trends-${record.month}`
            link.click()
        } catch (error) {
            message.error("Failed to open the report")
        } finally {
            setBusyId(null)
        }
    }

    const readAgain = async (record) => {
        try {
            setBusyId(record._id)
            const response = await readTrendReportForAdmin(record._id)
            message[response.data.success ? "success" : "warning"](response.data.message)
            fetchAll()
        } catch (error) {
            message.error(error.response?.data?.message || "Failed to read the report")
        } finally {
            setBusyId(null)
        }
    }

    const remove = async (record) => {
        try {
            await deleteTrendReportForAdmin(record._id)
            message.success("Report deleted")
            fetchAll()
        } catch (error) {
            message.error("Failed to delete the report")
        }
    }

    const columns = [
        { title: "Month", dataIndex: "month", render: (value) => dayjs(`${value}-01`).format("MMM YYYY") },
        { title: "File", render: (_, record) => `${record.fileName || "report"} · ${TYPES[record.contentType] || ""} · ${Math.max(1, Math.round(record.size / 1024))} KB` },
        {
            title: "Roles for the scout",
            render: (_, record) => (record.rolesError
                ? <Tag color="red">{record.rolesError}</Tag>
                : <span>{record.roles.length ? record.roles.join(", ") : "None named"}</span>),
        },
        { title: "Uploaded", render: (_, record) => dayjs(record.uploadedAt).format("DD MMM YYYY") },
        {
            title: "Action",
            render: (_, record) => (
                <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <Button size="small" onClick={() => open(record)} loading={busyId === record._id}>Download</Button>
                    <Button size="small" onClick={() => readAgain(record)} disabled={busyId === record._id}>Read again</Button>
                    <Popconfirm title="Delete this report?" onConfirm={() => remove(record)}>
                        <Button size="small" danger>Delete</Button>
                    </Popconfirm>
                </span>
            ),
        },
    ]

    return (
        <div>
            <Typography.Paragraph type="secondary">
                Upload the monthly “what's in demand, and why” report you write in Claude (PDF, Word or text, up to 5 MB).
                The job roles it names go to the careers scout as one more source, checked like every other candidate —
                nothing reaches students from here.
            </Typography.Paragraph>
            <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 16, flexWrap: "wrap" }}>
                <DatePicker picker="month" value={month} onChange={(value) => setMonth(value || dayjs())} allowClear={false} />
                <Upload accept=".pdf,.docx,.txt,.md" showUploadList={false} beforeUpload={upload}>
                    <Button type="primary" loading={uploading}>Upload report</Button>
                </Upload>
            </div>
            <Table rowKey="_id" columns={columns} dataSource={reports} loading={loading} pagination={{ pageSize: 12 }} scroll={{ x: true }} />
        </div>
    )
}

export default TrendReportsList
