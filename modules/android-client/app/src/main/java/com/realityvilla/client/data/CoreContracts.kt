package com.realityvilla.client.data

data class PublicBrandConfig(
    val brandName: String,
    val brandSlug: String,
    val environment: String,
    val apiVersion: String,
)

data class HealthCheckEntry(
    val id: String,
    val status: String,
    val latencyMs: Int,
    val message: String,
)

data class HealthProbeReport(
    val status: String,
    val service: String,
    val apiVersion: String,
    val environment: String,
    val uptimeSeconds: Long,
    val checks: List<HealthCheckEntry>,
    val timestamp: String,
)

data class VerifiedActor(
    val uid: String,
    val email: String,
    val emailVerified: Boolean,
    val displayName: String,
    val role: String,
    val status: String,
)

data class IdentityMePayload(
    val actor: VerifiedActor,
    val permissions: List<String>,
)

data class CoreApiException(
    val httpStatus: Int,
    val errorCode: String,
    override val message: String,
) : RuntimeException(message)
