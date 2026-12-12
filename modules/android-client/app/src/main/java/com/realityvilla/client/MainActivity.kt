package com.realityvilla.client

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.ui.graphics.Color
import com.realityvilla.client.auth.FirebaseAuthRepository
import com.realityvilla.client.network.CoreApiClient
import com.realityvilla.client.ui.CoreConsoleScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val authRepo = FirebaseAuthRepository()
        val apiClient = CoreApiClient(tokenProvider = authRepo)

        setContent {
            val dark = isSystemInDarkTheme()
            val scheme = if (dark) {
                darkColorScheme(
                    primary = Color(0xFFF8FAFC),
                    onPrimary = Color(0xFF0F172A),
                    secondary = Color(0xFFF59E0B),
                    background = Color(0xFF090D16),
                    surface = Color(0xFF111827),
                )
            } else {
                lightColorScheme(
                    primary = Color(0xFF0F172A),
                    onPrimary = Color(0xFFFFFFFF),
                    secondary = Color(0xFFB45309),
                    background = Color(0xFFF8FAFC),
                    surface = Color(0xFFFFFFFF),
                )
            }

            MaterialTheme(colorScheme = scheme) {
                CoreConsoleScreen(authRepo = authRepo, apiClient = apiClient)
            }
        }
    }
}
