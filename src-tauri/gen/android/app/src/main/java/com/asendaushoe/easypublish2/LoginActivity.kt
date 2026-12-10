package com.asendaushoe.easypublish2

import android.os.Bundle
import androidx.activity.OnBackPressedCallback

class LoginActivity : TauriActivity() {
    private external fun onBackHandler()
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        onBackPressedDispatcher.addCallback(
                this,
                object : OnBackPressedCallback(true) {
                    override fun handleOnBackPressed() {
                        onBackHandler()
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
        )
    }
}
