package com.realityvilla.client.network

import com.realityvilla.client.BuildConfig
import com.realityvilla.client.auth.TokenProvider
import com.realityvilla.client.data.CoreApiException
import com.realityvilla.client.data.HealthCheckEntry
import com.realityvilla.client.data.HealthProbeReport
import com.realityvilla.client.data.IdentityMePayload
import com.realityvilla.client.data.PublicBrandConfig
import com.realityvilla.client.data.VerifiedActor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * Native Android Core Platform v1 HTTP client.
 * - Connects directly to the shared Backend configured via BuildConfig.API_BASE_URL.
 * - Does NOT emit spoofed browser Origin headers (X-Client-Platform: android identifies native client).
 * - Never calculates roles or permissions locally; all identity & authorization comes from Backend.
 */
class CoreApiClient(
    private val baseUrl: String = BuildConfig.API_BASE_URL.trimEnd('/'),
    private val tokenProvider: TokenProvider,
    private val httpClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .followRedirects(false)
        .followSslRedirects(false)
        .build(),
) {
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    suspend fun getPublicConfig(): PublicBrandConfig = withContext(Dispatchers.IO) {
        val req = Request.Builder()
            .url("$baseUrl/api/v1/core/config/public")
            .header("X-Client-Platform", "android")
            .get()
            .build()

        val data = executeAndUnwrap(req)
        PublicBrandConfig(
            brandName = data.optString("brandName", "Reality Villa"),
            brandSlug = data.optString("brandSlug", "reality-villa"),
            environment = data.optString("environment", "development"),
            apiVersion = data.optString("apiVersion", "1.0.0"),
        )
    }

    suspend fun getHealthReport(): HealthProbeReport = withContext(Dispatchers.IO) {
        val req = Request.Builder()
            .url("$baseUrl/api/v1/core/health")
            .header("X-Client-Platform", "android")
            .get()
            .build()

        httpClient.newCall(req).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            val envelope = JSONObject(raw)
            val data = envelope.optJSONObject("data")
                ?: throw CoreApiException(
                    response.code,
                    "CORE_INVALID_RESPONSE",
                    "Missing health payload from Backend.",
                )
            val checksArr = data.optJSONArray("checks") ?: JSONArray()
            val checks = buildList {
                for (i in 0 until checksArr.length()) {
                    val item = checksArr.getJSONObject(i)
                    add(
                        HealthCheckEntry(
                            id = item.getString("id"),
                            status = item.getString("status"),
                            latencyMs = item.optInt("latencyMs", 0),
                            message = item.optString("message", ""),
                        ),
                    )
                }
            }
            HealthProbeReport(
                status = data.getString("status"),
                service = data.optString("service", "core-platform"),
                apiVersion = data.optString("apiVersion", "1.0.0"),
                environment = data.optString("environment", "development"),
                uptimeSeconds = data.optLong("uptimeSeconds", 0L),
                checks = checks,
                timestamp = data.optString("timestamp", ""),
            )
        }
    }

    suspend fun getIdentityMe(): IdentityMePayload = withContext(Dispatchers.IO) {
        val req = authenticatedRequestBuilder("/api/v1/core/identity/me")
            .get()
            .build()

        val data = executeAndUnwrap(req)
        val actorJson = data.getJSONObject("actor")
        val permsArr = data.optJSONArray("permissions") ?: JSONArray()
        val permissions = buildList {
            for (i in 0 until permsArr.length()) {
                add(permsArr.getString(i))
            }
        }
        IdentityMePayload(
            actor = VerifiedActor(
                uid = actorJson.getString("uid"),
                email = actorJson.optString("email", ""),
                emailVerified = actorJson.optBoolean("emailVerified", false),
                displayName = actorJson.optString("displayName", ""),
                role = actorJson.getString("role"),
                status = actorJson.getString("status"),
            ),
            permissions = permissions,
        )
    }

    suspend fun updateDisplayName(displayName: String): VerifiedActor = withContext(Dispatchers.IO) {
        val bodyJson = JSONObject().put("displayName", displayName.trim()).toString()
        val req = authenticatedRequestBuilder("/api/v1/core/identity/me")
            .patch(bodyJson.toRequestBody(jsonMediaType))
            .build()

        val data = executeAndUnwrap(req)
        VerifiedActor(
            uid = data.getString("uid"),
            email = "",
            emailVerified = true,
            displayName = data.getString("displayName"),
            role = data.getString("role"),
            status = data.getString("status"),
        )
    }

    private suspend fun authenticatedRequestBuilder(routePath: String): Request.Builder {
        val token = tokenProvider.getFreshIdToken(false)
            ?: throw CoreApiException(401, "CORE_UNAUTHORIZED", "Sign in required before calling protected Core APIs.")
        return Request.Builder()
            .url("$baseUrl$routePath")
            .header("Authorization", "Bearer $token")
            .header("X-Client-Platform", "android")
    }

    private fun executeAndUnwrap(req: Request): JSONObject {
        httpClient.newCall(req).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            val envelope = if (raw.isNotEmpty()) JSONObject(raw) else JSONObject()
            if (!response.isSuccessful || !envelope.optBoolean("ok", false)) {
                val err = envelope.optJSONObject("error")
                val code = err?.optString("code", "CORE_HTTP_ERROR") ?: "CORE_HTTP_ERROR"
                val message = err?.optString("message", "Backend error HTTP ${response.code}")
                    ?: "Backend error HTTP ${response.code}"
                throw CoreApiException(response.code, code, message)
            }
            return envelope.getJSONObject("data")
        }
    }
}
