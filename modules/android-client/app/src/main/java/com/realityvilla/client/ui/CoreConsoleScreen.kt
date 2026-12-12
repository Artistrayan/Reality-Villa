package com.realityvilla.client.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.realityvilla.client.BuildConfig
import com.realityvilla.client.auth.FirebaseAuthRepository
import com.realityvilla.client.data.HealthProbeReport
import com.realityvilla.client.data.IdentityMePayload
import com.realityvilla.client.data.PublicBrandConfig
import com.realityvilla.client.network.CoreApiClient
import kotlinx.coroutines.launch

@Composable
fun CoreConsoleScreen(
    authRepo: FirebaseAuthRepository,
    apiClient: CoreApiClient,
) {
    val scope = rememberCoroutineScope()
    var loading by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var statusMsg by remember { mutableStateOf<String?>(null) }

    var brandConfig by remember { mutableStateOf<PublicBrandConfig?>(null) }
    var healthReport by remember { mutableStateOf<HealthProbeReport?>(null) }
    var identity by remember { mutableStateOf<IdentityMePayload?>(null) }

    var emailInput by remember { mutableStateOf("") }
    var passwordInput by remember { mutableStateOf("") }
    var displayNameInput by remember { mutableStateOf("") }

    suspend fun refreshAll() {
        loading = true
        errorMsg = null
        try {
            brandConfig = apiClient.getPublicConfig()
            healthReport = apiClient.getHealthReport()
            if (authRepo.isSignedIn()) {
                val me = apiClient.getIdentityMe()
                identity = me
                displayNameInput = me.actor.displayName
            } else {
                identity = null
            }
        } catch (t: Throwable) {
            errorMsg = t.message ?: "Unable to connect to Backend."
        } finally {
            loading = false
        }
    }

    LaunchedEffect(Unit) {
        refreshAll()
    }

    Scaffold { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text(
                text = brandConfig?.brandName ?: "Reality Villa",
                style = MaterialTheme.typography.headlineSmall,
            )
            Text(
                text = "Backend: ${BuildConfig.API_BASE_URL} · API v${brandConfig?.apiVersion ?: "1.0.0"}",
                style = MaterialTheme.typography.bodySmall,
                fontFamily = FontFamily.Monospace,
            )

            errorMsg?.let { msg ->
                Surface(
                    color = MaterialTheme.colorScheme.errorContainer,
                    shape = MaterialTheme.shapes.medium,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = msg,
                        color = MaterialTheme.colorScheme.onErrorContainer,
                        modifier = Modifier.padding(12.dp),
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }

            statusMsg?.let { msg ->
                Surface(
                    color = MaterialTheme.colorScheme.secondaryContainer,
                    shape = MaterialTheme.shapes.medium,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = msg,
                        color = MaterialTheme.colorScheme.onSecondaryContainer,
                        modifier = Modifier.padding(12.dp),
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }

            if (loading) {
                CircularProgressIndicator()
            }

            healthReport?.let { report ->
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text("Backend Readiness: ${report.status}", style = MaterialTheme.typography.titleMedium)
                        report.checks.forEach { chk ->
                            Text(
                                text = "• ${chk.id}: ${chk.status} (${chk.latencyMs}ms)",
                                style = MaterialTheme.typography.bodySmall,
                                fontFamily = FontFamily.Monospace,
                            )
                        }
                    }
                }
            }

            if (identity == null) {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text("Firebase Sign-In (Backend Verified)", style = MaterialTheme.typography.titleMedium)
                        OutlinedTextField(
                            value = emailInput,
                            onValueChange = { emailInput = it },
                            label = { Text("Email") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(
                            value = passwordInput,
                            onValueChange = { passwordInput = it },
                            label = { Text("Password") },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Button(
                            onClick = {
                                scope.launch {
                                    busy = true
                                    errorMsg = null
                                    try {
                                        authRepo.signInWithEmailPassword(emailInput, passwordInput)
                                        refreshAll()
                                    } catch (t: Throwable) {
                                        errorMsg = t.message ?: "Authentication failed."
                                    } finally {
                                        busy = false
                                    }
                                }
                            },
                            enabled = !busy && emailInput.isNotBlank() && passwordInput.isNotBlank(),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text("Sign In & Sync Identity")
                        }
                    }
                }
            } else {
                val me = identity!!
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text("Verified Actor (Authoritative Backend)", style = MaterialTheme.typography.titleMedium)
                        Text("UID: ${me.actor.uid}", fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.bodySmall)
                        Text("Role: ${me.actor.role} · Status: ${me.actor.status}", fontFamily = FontFamily.Monospace)
                        Text("Permissions: ${me.permissions.size} scopes granted by server", style = MaterialTheme.typography.bodySmall)

                        Spacer(modifier = Modifier.height(4.dp))
                        OutlinedTextField(
                            value = displayNameInput,
                            onValueChange = { displayNameInput = it },
                            label = { Text("Display Name") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = {
                                    scope.launch {
                                        busy = true
                                        errorMsg = null
                                        statusMsg = null
                                        try {
                                            val updated = apiClient.updateDisplayName(displayNameInput)
                                            statusMsg = "Updated display name to ${updated.displayName}"
                                            refreshAll()
                                        } catch (t: Throwable) {
                                            errorMsg = t.message ?: "Update failed."
                                        } finally {
                                            busy = false
                                        }
                                    }
                                },
                                enabled = !busy && displayNameInput.isNotBlank(),
                            ) {
                                Text("Save Name")
                            }
                            OutlinedButton(
                                onClick = {
                                    authRepo.signOut()
                                    identity = null
                                    statusMsg = "Signed out."
                                },
                            ) {
                                Text("Sign Out")
                            }
                        }
                    }
                }
            }

            OutlinedButton(
                onClick = { scope.launch { refreshAll() } },
                enabled = !loading && !busy,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Refresh Live Backend State")
            }
        }
    }
}
