/* Plain-language explanations for "Go deeper" sheets and the About & research page. */
(function (root) {
  'use strict';
  root.HearthContent = {
    flags: {
      unknown: {
        title: 'Not on your known list',
        body: ['Hearth found a charge that repeats on a schedule, but it isn\'t in your list of subscriptions you know about.',
          'This is the most common sign of a forgotten subscription: something you signed up for once, for a trial, a one-time need or a gift, that keeps renewing.'],
        todo: ['Search your email for the merchant name to find the signup receipt.',
          'If you use it, tap "I use this" and Hearth will stop flagging it.']
      },
      price: {
        title: 'The price went up',
        body: ['Subscriptions often raise prices with only an email notice. Because the charge is automatic, many people never notice.'],
        todo: ['Check whether a cheaper plan exists (an ad-supported tier, an annual plan, a family plan you could share).',
          'Some services offer a retention discount when you start to cancel.']
      },
      trial: {
        title: 'Possibly a trial that turned paid',
        body: ['The first charge from this merchant is recent. Free trials usually ask for a card and start charging automatically when the trial ends.'],
        todo: ['Decide now whether you want it, before it becomes a habit.']
      },
      quiet: {
        title: 'Small and quiet',
        body: ['Small monthly charges are easy to overlook on a statement. Over a year they add up: $7 a month is $84 a year.'],
        todo: ['Ask: did I use this in the last month? If not, cancel it. You can usually sign up again later.']
      },
      overlap: {
        title: 'Overlapping services',
        body: ['You pay for several services of the same kind at once. Many households rotate instead: keep one or two streaming services, cancel the rest, and switch when a show you want comes out.'],
        todo: ['Pick the one you use most this month and pause or cancel the others.']
      },
      multi: {
        title: 'Billed to more than one card',
        body: ['The same merchant charges two different accounts. This can mean two separate signups, for example one on your card and one on a partner\'s.'],
        todo: ['Log in to each account and check whether both are active. Keep one.']
      },
      twin: {
        title: 'Same service, billed twice',
        body: ['Two recurring charges look like the same company with slightly different statement text. That often means a duplicate account or an old plan that was never closed.'],
        todo: ['Check the service\'s account page for every plan. Card statements show a different descriptor per plan or app store.']
      },
      renewal: {
        title: 'Annual renewal coming up',
        body: ['Annual plans renew once a year for the full amount. They are the easiest to forget because you only see them once.'],
        todo: ['Decide before the renewal date. Cancelling usually keeps access until the paid year ends.']
      }
    },
    cancelHowTo: [
      'iPhone and iPad: Settings, tap your name, then Subscriptions. Charges that show "APPLE.COM/BILL" on a statement are managed here.',
      'Android: Google Play Store, tap your profile icon, then Payments & subscriptions, then Subscriptions.',
      'Other services: cancel in the account or billing settings on the company\'s website. Keep the confirmation email.',
      'If a company makes cancelling hard, your card issuer can often stop future recurring charges from that merchant.'
    ],
    duplicate: {
      title: 'Possible duplicate charge',
      body: ['The same merchant charged the same amount twice within three days. Sometimes this is correct (two separate purchases), and sometimes a payment ran twice.'],
      todo: ['Check your receipt. If you were charged twice, ask the merchant first.',
        'For credit cards, the US Fair Credit Billing Act lets you dispute a billing error in writing within 60 days of the statement that shows it. Debit card errors also have time limits, so report them quickly.']
    },
    outlier: {
      title: 'Much larger than usual',
      body: ['This charge is far above what you normally spend at this merchant (or in this category). Hearth compares it with the median of your other charges and how much they usually vary.'],
      todo: ['If you recognise it, tap "This is fine" to hide it.', 'If you don\'t, contact your bank right away.']
    },
    spike: {
      title: 'Category spending jumped',
      body: ['Spending in this category in the latest full month was well above your average for the earlier months.'],
      todo: ['Tap through the transactions to see what drove it. One big purchase is different from many small ones.']
    },
    newLarge: {
      title: 'Large charge at a new merchant',
      body: ['You hadn\'t paid this merchant before in your data, and the charge is above your large-purchase threshold. Fraud often shows up as a new merchant.'],
      todo: ['Confirm you made this purchase. If not, call the number on the back of your card.']
    },
    fees: {
      title: 'Fees and interest',
      body: ['Late fees, overdraft fees and interest charges are money that buys nothing.'],
      todo: ['Set up autopay for at least the minimum on every card and loan.', 'Many banks waive a first late or overdraft fee if you ask.']
    },
    debt: {
      minimum: {
        title: 'Paying only the minimum',
        body: ['On a high-interest card, most of a minimum payment goes to interest. US card statements must show how long paying only the minimum would take.',
          'Paying even a little more than the minimum shortens the time a lot. Move the slider to see it.']
      },
      never: {
        title: 'The balance is not going down',
        body: ['Your average payment is smaller than the interest added each month, so the balance grows or stays flat.'],
        todo: ['Raise the payment above the monthly interest shown, or ask the lender about a hardship plan or lower rate.']
      },
      missed: {
        title: 'Month with no payment found',
        body: ['Hearth found no payment matching this debt in that month. It may have been paid from an account you haven\'t imported, or under different statement text.'],
        todo: ['Check the lender\'s website. A payment 30 or more days late can be reported to credit bureaus.']
      },
      strategy: {
        title: 'Which debt to pay first',
        body: ['Avalanche: pay the minimum on everything, and put extra money on the highest interest rate first. This saves the most interest.',
          'Snowball: put extra money on the smallest balance first. You pay a little more interest, but you clear whole debts sooner.',
          'Research on this is mixed. A study by Gal and McShane (Journal of Marketing Research, 2012) found that closing out individual accounts was linked to paying off more debt overall. The math favours avalanche. Pick the one you will stick with.']
      }
    },
    research: [
      { h: 'How Hearth finds subscriptions',
        p: 'It groups charges by merchant, measures the gaps between them, and looks for a steady weekly, monthly, quarterly or yearly rhythm with a steady amount. Rent, utilities, insurance and loan payments are kept out of the subscription list.' },
      { h: 'How "unusual" is decided',
        p: 'Hearth uses a robust z-score: how far a charge is from the median, measured in units of the median absolute deviation. Iglewicz and Hoaglin (1993) suggest a cutoff near 3.5 for this score; Hearth uses 3 by default and lets you change it. It also requires a charge to be at least twice the usual amount, so ordinary variation isn\'t flagged.' },
      { h: 'What people underestimate',
        p: 'Surveys repeatedly find people underestimate what they spend on subscriptions. One widely reported 2022 survey by C+R Research found people guessed about $86 a month and actually spent about $219. Surveys like this are self-reported and not a precise measure, but the direction is consistent.' },
      { h: 'What Hearth cannot know',
        p: 'It sees only the statements you import. It cannot tell whether you use a service, and it can\'t see accounts you haven\'t added. Treat every flag as a question to check, not a verdict.' }
    ],
    sources: [
      ['Consumer Financial Protection Bureau: credit cards', 'https://www.consumerfinance.gov/consumer-tools/credit-cards/'],
      ['Consumer Financial Protection Bureau: debt collection and paying down debt', 'https://www.consumerfinance.gov/consumer-tools/debt-collection/'],
      ['Google Play Help: cancel, pause or change a subscription', 'https://support.google.com/googleplay/answer/7018481'],
      ['Gal, D. and McShane, B. (2012). Can small victories help win the war? Journal of Marketing Research 49(4).', ''],
      ['Iglewicz, B. and Hoaglin, D. (1993). How to Detect and Handle Outliers. ASQC Quality Press.', ''],
      ['PDF statements are read on this device with Mozilla pdf.js (Apache License 2.0).', 'https://mozilla.github.io/pdf.js/']
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
