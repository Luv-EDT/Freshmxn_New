import axiosInstance from "./axiosInstance"

export async function getProposalsForAdmin(status) {
    const response = await axiosInstance.get("/dataUpdates/getProposalsForAdmin", { params: { status } })
    return response
}

export async function decideProposalForAdmin(id, decision, adminNote) {
    const response = await axiosInstance.put(`/dataUpdates/decideProposalForAdmin/${id}`, { decision, adminNote })
    return response
}

export async function exportPatchForAdmin() {
    const response = await axiosInstance.get("/dataUpdates/exportPatchForAdmin")
    return response
}

export async function getScoutForAdmin(status) {
    const response = await axiosInstance.get("/dataUpdates/getScoutForAdmin", { params: { status } })
    return response
}

export async function decideScoutForAdmin(id, decision, adminNote) {
    const response = await axiosInstance.put(`/dataUpdates/decideScoutForAdmin/${id}`, { decision, adminNote })
    return response
}

export async function decideDraftForAdmin(candidateId, decision, adminNote) {
    const response = await axiosInstance.put(`/dataUpdates/decideDraftForAdmin/${candidateId}`, { decision, adminNote })
    return response
}

export async function getAiUsageForAdmin(month) {
    const response = await axiosInstance.get("/dataUpdates/getAiUsageForAdmin", { params: { month } })
    return response
}

export async function getModelChoiceForAdmin() {
    const response = await axiosInstance.get("/dataUpdates/getModelChoiceForAdmin")
    return response
}

export async function setResearchModelForAdmin(model) {
    const response = await axiosInstance.put("/dataUpdates/setResearchModelForAdmin", { model })
    return response
}

export async function getActivityFoldsForAdmin() {
    const response = await axiosInstance.get("/dataUpdates/getActivityFoldsForAdmin")
    return response
}

export async function splitActivityFoldForAdmin(rowId, text) {
    const response = await axiosInstance.put(`/dataUpdates/splitActivityFoldForAdmin/${rowId}`, { text })
    return response
}

// Round 31: a name or an email (several matches come back as `choices`)
export async function getActivityReadingsForAdmin(q) {
    const response = await axiosInstance.get("/dataUpdates/getActivityReadingsForAdmin", { params: { q } })
    return response
}

// Round 26: related_careers.json, read only
export async function getRelatedCareersForAdmin() {
    const response = await axiosInstance.get("/dataUpdates/getRelatedCareersForAdmin")
    return response
}

// the owner's monthly trends reports (Round 50) — admin only
export async function listTrendReportsForAdmin() {
    const response = await axiosInstance.get("/trendReports/list")
    return response
}

export async function uploadTrendReportForAdmin(body) {
    const response = await axiosInstance.post("/trendReports/upload", body)
    return response
}

export async function getTrendReportFileForAdmin(id) {
    const response = await axiosInstance.get(`/trendReports/file/${id}`)
    return response
}

export async function readTrendReportForAdmin(id) {
    const response = await axiosInstance.post(`/trendReports/read/${id}`)
    return response
}

export async function deleteTrendReportForAdmin(id) {
    const response = await axiosInstance.delete(`/trendReports/delete/${id}`)
    return response
}
