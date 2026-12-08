'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Send } from 'lucide-react';
import { errorMessage, useToast } from '@/hooks/useToast';
import { sendTelegramReport } from '@/lib/telegram-report';

interface Budget {
  id: string;
  year: number;
  month: number;
}

interface BudgetItem {
  id: string;
  budget_id: string;
  category_id: string;
  category_name: string;
  amount: number;
  spent: number;
}

interface SendToTelegramButtonProps {
  budget: Budget | null;
  budgetItems: BudgetItem[];
  incomeTotal: number;
}

export function SendToTelegramButton({
  budget,
  budgetItems,
  incomeTotal,
}: SendToTelegramButtonProps) {
  const [isSending, setIsSending] = useState(false);
  const { toast } = useToast();
  const router = useRouter();

  const formatBudgetMessage = (
    budget: Budget,
    budgetItems: BudgetItem[],
    incomeTotal: number
  ): string => {
    const month = new Date(budget.year, budget.month - 1).toLocaleDateString(
      'en-US',
      { month: 'long', year: 'numeric' }
    );

    // Calculate totals
    const totalBudget = budgetItems.reduce(
      (sum, item) => sum + Number(item.amount || 0),
      0
    );
    const totalSpent = budgetItems.reduce(
      (sum, item) => sum + Number(item.spent || 0),
      0
    );
    const remaining = totalBudget - totalSpent;
    const spentPercentage =
      totalBudget > 0 ? ((totalSpent / totalBudget) * 100).toFixed(1) : '0';

    // Build message with HTML formatting
    let message = `<b>💰 Budget Summary - ${month}</b>\n\n`;
    message += `<b>Expected Income:</b> $${Number(incomeTotal || 0).toFixed(2)}\n\n`;

    message += `<b>📊 Budget Overview:</b>\n`;
    message += `• Total Budget: $${totalBudget.toFixed(2)}\n`;
    message += `• Total Spent: $${totalSpent.toFixed(2)} (${spentPercentage}%)\n`;
    message += `• Remaining: $${remaining.toFixed(2)}\n\n`;

    if (budgetItems.length > 0) {
      message += `<b>📋 Categories:</b>\n`;
      budgetItems.forEach((item) => {
        const itemAmount = Number(item.amount || 0);
        message += `- ${item.category_name}: $${itemAmount.toFixed(2)}\n`;
      });
    }

    message += `\n<i>Generated at ${new Date().toLocaleString()}</i>`;

    return message;
  };

  const handleSendToTelegram = async () => {
    if (isSending) return;
    // Check if budget exists first
    if (!budget) {
      toast({
        title: 'No Budget Selected',
        description: 'Please select a month with a budget first.',
        variant: 'destructive',
      });
      return;
    }

    setIsSending(true);

    try {
      const message = formatBudgetMessage(budget, budgetItems, incomeTotal);
      const result = await sendTelegramReport(message, {
        budget_id: budget.id,
        month: budget.month,
        year: budget.year,
      });

      if (result === 'not_connected') {
        toast({
          title: 'Telegram Not Connected',
          description: 'Please connect your Telegram account first.',
          variant: 'destructive',
        });
        router.push('/settings');
        return;
      }

      toast({
        title: 'Sent to Telegram',
        description: 'Your budget summary has been sent successfully!',
      });
    } catch (error) {
      console.error('Failed to send to Telegram:', error);
      toast({
        title: 'Failed to Send',
        description: errorMessage(
          error,
          'Could not send budget to Telegram. Please try again.'
        ),
        variant: 'destructive',
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Button
      onClick={handleSendToTelegram}
      loading={isSending}
      disabled={!budget}
      variant="outline"
      size="sm"
      className="w-full gap-2 sm:w-auto"
    >
      <Send className="h-4 w-4" />
      {isSending ? 'Sending…' : 'Send to Telegram'}
    </Button>
  );
}
