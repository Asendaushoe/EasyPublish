package com.asendaushoe.easypublish2

import android.content.Context
import android.os.Bundle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private external fun initNdkContext(context: Context)
  private external fun onBackHandler()
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    // 暴露context到rust上下文，keyring需要使用
    initNdkContext(this.applicationContext)
  }
}
