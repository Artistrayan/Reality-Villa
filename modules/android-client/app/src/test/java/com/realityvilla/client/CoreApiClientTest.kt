package com.realityvilla.client

import com.realityvilla.client.auth.TokenProvider
import com.realityvilla.client.data.CoreApiException
import com.realityvilla.client.network.CoreApiClient
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Test

class CoreApiClientTest {
    private lateinit var server: MockWebServer

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun sendsNativeAndroidHeadersWithoutBrowserOriginAndParsesIdentityMe() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(
                    """
                    {
                      "ok": true,
                      "apiVersion": "1.0.0",
                      "correlationId": "corr_test_1",
                      "timestamp": "2026-12-11T00:00:00Z",
                      "data": {
                        "actor": {
                          "uid": "uid_android_1",
                          "email": "player@example.com",
                          "emailVerified": true,
                          "displayName": "Player One",
                          "role": "contestant",
                          "status": "active"
                        },
                        "permissions": ["platform:read", "identity:self:read"]
                      }
                    }
                    """.trimIndent(),
                ),
        )

        val tokenProvider = object : TokenProvider {
            override suspend fun getFreshIdToken(forceRefresh: Boolean) = "firebase_jwt_token_123"
            override fun currentUserEmail() = "player@example.com"
            override fun isSignedIn() = true
        }

        val client = CoreApiClient(
            baseUrl = server.url("/").toString().trimEnd('/'),
            tokenProvider = tokenProvider,
        )

        val me = client.getIdentityMe()
        assertEquals("uid_android_1", me.actor.uid)
        assertEquals("contestant", me.actor.role)
        assertEquals(2, me.permissions.size)

        val recorded = server.takeRequest()
        assertEquals("/api/v1/core/identity/me", recorded.path)
        assertEquals("Bearer firebase_jwt_token_123", recorded.getHeader("Authorization"))
        assertEquals("android", recorded.getHeader("X-Client-Platform"))
        assertNull("Native Android client must not send a browser Origin header", recorded.getHeader("Origin"))
    }

    @Test
    fun throwsCoreApiExceptionOn403ForbiddenFromBackend() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(403)
                .setBody(
                    """
                    {
                      "ok": false,
                      "apiVersion": "1.0.0",
                      "correlationId": "corr_denied_1",
                      "timestamp": "2026-12-11T00:00:00Z",
                      "error": {
                        "code": "CORE_FORBIDDEN",
                        "message": "Role lacks required permission."
                      }
                    }
                    """.trimIndent(),
                ),
        )

        val tokenProvider = object : TokenProvider {
            override suspend fun getFreshIdToken(forceRefresh: Boolean) = "firebase_jwt_token_123"
            override fun currentUserEmail() = "player@example.com"
            override fun isSignedIn() = true
        }

        val client = CoreApiClient(
            baseUrl = server.url("/").toString().trimEnd('/'),
            tokenProvider = tokenProvider,
        )

        val ex = assertThrows(CoreApiException::class.java) {
            kotlinx.coroutines.runBlocking { client.getIdentityMe() }
        }
        assertEquals(403, ex.httpStatus)
        assertEquals("CORE_FORBIDDEN", ex.errorCode)
    }
}
