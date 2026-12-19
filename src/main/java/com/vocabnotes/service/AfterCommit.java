package com.vocabnotes.service;

import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

// 交易提交後才執行，避免 rollback 時索引與資料庫不一致；沒有交易時直接執行
final class AfterCommit {

    private AfterCommit() {
    }

    static void run(Runnable task) {

        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            task.run();
            return;
        }

        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        task.run();
                    }
                });
    }
}
