package com.realityvilla.client.auth

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import kotlinx.coroutines.tasks.await

interface TokenProvider {
    suspend fun getFreshIdToken(forceRefresh: Boolean = false): String?
    fun currentUserEmail(): String?
    fun isSignedIn(): Boolean
}

class FirebaseAuthRepository(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
) : TokenProvider {

    override fun isSignedIn(): Boolean = auth.currentUser != null

    override fun currentUserEmail(): String? = auth.currentUser?.email

    fun currentUser(): FirebaseUser? = auth.currentUser

    suspend fun signInWithEmailPassword(email: String, password: String): FirebaseUser {
        val result = auth.signInWithEmailAndPassword(email.trim(), password).await()
        return result.user ?: throw IllegalStateException("Firebase Auth returned null user.")
    }

    override suspend fun getFreshIdToken(forceRefresh: Boolean): String? {
        val user = auth.currentUser ?: return null
        val tokenResult = user.getIdToken(forceRefresh).await()
        return tokenResult.token
    }

    fun signOut() {
        auth.signOut()
    }
}
