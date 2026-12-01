"""Generate fictional PDF statements (and their answer keys) to test Hearth's PDF import.

  checking.pdf   Withdrawals / Deposits / Balance columns, wrapped description, two pages
  card.pdf       credit card, Dec 2026 -> Jan 2027, two dates per row, sections, CR-less negatives
  signed.pdf     single signed Amount column: -x, +x, (x), x-, month-name dates
  scanned.pdf    no text layer (like a scan) -> Hearth should explain it can't read it
  locked.pdf     signed.pdf with the password "hearth123"
"""
import json
import sys
from pathlib import Path

from reportlab.lib.pagesizes import letter
from reportlab.lib.utils import ImageReader  # noqa: F401  (reportlab import check)
from reportlab.pdfgen import canvas
from reportlab.lib import pdfencrypt

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent / "pdf"
OUT.mkdir(parents=True, exist_ok=True)
truth = {}


def money(v):
    return f"{v:,.2f}"


# ---------------------------------------------------------------- checking
def checking():
    c = canvas.Canvas(str(OUT / "checking.pdf"), pagesize=letter)
    rows = [  # date, desc, withdrawal, deposit, continuation
        ("10/01", "OAK RIDGE APARTMENTS RENT", 1850.00, None, None),
        ("10/02", "ACME CORP PAYROLL DIRECT DEP", None, 3150.00, None),
        ("10/03", "NETFLIX.COM", 15.49, None, None),
        ("10/05", "GEICO INSURANCE", 128.50, None, None),
        ("10/06", "COINBASE.COM ACH TRANSFER", 100.00, None, None),
        ("10/09", "TRADER JOE'S #552", 84.12, None, "OAKLAND CA"),
        ("10/12", "CITY ELECTRIC CO", 212.40, None, None),
        ("10/16", "ACME CORP PAYROLL DIRECT DEP", None, 3150.00, None),
        ("10/18", "REFUND AMAZON MKTPLACE", None, 23.99, None),
        ("10/21", "TOYOTA FINANCIAL AUTO PAY", 389.00, None, None),
        ("10/30", "ACME CORP PAYROLL DIRECT DEP", None, 3150.00, None),
        ("10/31", "MONTHLY SERVICE FEE", 5.00, None, None),
    ]
    bal = 2410.55

    def header(page):
        c.setFont("Helvetica-Bold", 14); c.drawString(50, 750, "Sunrise Community Bank")
        c.setFont("Helvetica", 10)
        c.drawString(50, 734, "Everyday Checking  Account XXXXXX1234")
        c.drawString(50, 720, "Statement Period: October 1, 2026 through October 31, 2026")
        c.drawString(460, 750, f"Page {page} of 2")
        c.setFont("Helvetica-Bold", 10); y = 690
        c.drawString(50, y, "Date"); c.drawString(100, y, "Description")
        c.drawRightString(400, y, "Withdrawals"); c.drawRightString(480, y, "Deposits"); c.drawRightString(560, y, "Balance")
        c.setFont("Helvetica", 10)
        return y - 18

    y = header(1)
    c.drawString(100, y, "Beginning Balance"); c.drawRightString(560, y, money(bal)); y -= 16
    expected = []
    for i, (d, desc, wd, dep, cont) in enumerate(rows):
        if i == 9:  # page break
            c.showPage(); y = header(2)
        bal = round(bal - (wd or 0) + (dep or 0), 2)
        c.drawString(50, y, d); c.drawString(100, y, desc)
        if wd: c.drawRightString(400, y, money(wd))
        if dep: c.drawRightString(480, y, money(dep))
        c.drawRightString(560, y, money(bal)); y -= 14
        if cont:
            c.drawString(100, y, cont); y -= 14
        y -= 2
        expected.append({"date": "2026-" + d.replace("/", "-"), "description": desc + (" " + cont if cont else ""), "amount": round(dep if dep else -wd, 2)})
    y -= 6
    c.setFont("Helvetica-Bold", 10)
    c.drawString(100, y, "Total withdrawals"); c.drawRightString(400, y, money(sum(r[2] or 0 for r in rows))); y -= 14
    c.drawString(100, y, "Ending Balance"); c.drawRightString(560, y, money(bal))
    c.save()
    truth["checking.pdf"] = {"kind": "bank", "rows": expected}


# ---------------------------------------------------------------- credit card
def card():
    c = canvas.Canvas(str(OUT / "card.pdf"), pagesize=letter)
    c.setFont("Helvetica-Bold", 14); c.drawString(50, 750, "Northstar Visa Signature")
    c.setFont("Helvetica", 10)
    for i, t in enumerate(["Account ending in 4321", "Statement Closing Date 01/05/2027", "Opening/Closing Date 12/06/26 - 01/05/27",
                           "New Balance $1,662.78", "Minimum Payment Due $35.00", "Payment Due Date 01/30/2027", "Credit Limit $5,000"]):
        c.drawString(50 if i < 3 else 330, 732 - (i % 4) * 14 if i >= 3 else 732 - i * 14, t)
    y = 650
    c.setFont("Helvetica-Bold", 10)
    c.drawString(50, y, "Trans Date"); c.drawString(120, y, "Post Date"); c.drawString(190, y, "Description"); c.drawRightString(560, y, "Amount")
    y -= 22
    sections = [
        ("PAYMENTS AND OTHER CREDITS", [("12/15", "12/15", "PAYMENT THANK YOU", -500.00), ("12/20", "12/21", "AMAZON MKTPLACE RETURN", -23.99)]),
        ("PURCHASES", [("12/08", "12/09", "SPOTIFY USA", 11.99), ("12/24", "12/26", "BEST BUY 00342", 1149.99),
                       ("01/02", "01/03", "SHELL OIL 5744", 48.20), ("01/04", "01/05", "STARBUCKS STORE 1123", 6.45)]),
        ("FEES CHARGED", [("12/28", "12/28", "LATE FEE", 39.00)]),
        ("INTEREST CHARGED", [("01/05", "01/05", "INTEREST CHARGE ON PURCHASES", 22.14)]),
    ]
    expected = []
    for title, rows in sections:
        c.setFont("Helvetica-Bold", 10); c.drawString(50, y, title); y -= 16
        c.setFont("Helvetica", 10)
        for td, pd, desc, amt in rows:
            c.drawString(50, y, td); c.drawString(120, y, pd); c.drawString(190, y, desc)
            c.drawRightString(560, y, ("-" if amt < 0 else "") + money(abs(amt))); y -= 14
            yr = 2026 if td.startswith("12") else 2027
            # On a card, purchases/fees are money out; payments and returns are money in.
            expected.append({"date": f"{yr}-{td.replace('/', '-')}", "description": desc, "amount": round(-amt, 2)})
        c.setFont("Helvetica-Bold", 10)
        c.drawString(190, y, f"Total {title.lower()}"); c.drawRightString(560, y, money(abs(sum(r[3] for r in rows)))); y -= 22
    c.setFont("Helvetica", 9); c.drawString(50, y, "Total fees charged in 2026 $39.00")
    c.save()
    truth["card.pdf"] = {"kind": "card", "rows": expected}


# ---------------------------------------------------------------- signed amounts
SIGNED_ROWS = [("Nov 03", "SAFEWAY #1234", "-67.20", -67.20), ("Nov 04", "ZELLE FROM JOHN DOE", "+120.00", 120.00),
               ("Nov 12", "CHECK 1042", "(250.00)", -250.00), ("Nov 15", "INTEREST PAID", "0.42", 0.42),
               ("Nov 20", "UBER TRIP", "$18.40-", -18.40), ("Nov 28", "DOORDASH*THAI PALACE", "-32.10", -32.10)]


def signed(path, password=None):
    enc = pdfencrypt.StandardEncryption(password, ownerPassword=password + "-owner") if password else None
    c = canvas.Canvas(str(path), pagesize=letter, encrypt=enc)
    c.setFont("Helvetica-Bold", 14); c.drawString(50, 750, "Riverbank Online Statement")
    c.setFont("Helvetica", 10); c.drawString(50, 732, "Statement date: Nov 30, 2026")
    y = 690
    c.setFont("Helvetica-Bold", 10); c.drawString(50, y, "Date"); c.drawString(120, y, "Description"); c.drawRightString(560, y, "Amount"); y -= 18
    c.setFont("Helvetica", 10)
    for d, desc, shown, _ in SIGNED_ROWS:
        c.drawString(50, y, d); c.drawString(120, y, desc); c.drawRightString(560, y, shown); y -= 15
    c.save()


def scanned():
    c = canvas.Canvas(str(OUT / "scanned.pdf"), pagesize=letter)
    for i in range(30):  # gray "text-like" bars, no text layer
        c.setFillGray(0.3); c.rect(50, 720 - i * 18, 300 + (i * 37) % 200, 8, stroke=0, fill=1)
    c.save()


checking(); card()
signed(OUT / "signed.pdf"); signed(OUT / "locked.pdf", password="hearth123"); scanned()
exp = [{"date": "2026-11-" + d.split()[1], "description": desc, "amount": amt} for d, desc, _, amt in SIGNED_ROWS]
truth["signed.pdf"] = {"kind": "bank", "rows": exp}
truth["locked.pdf"] = {"kind": "bank", "rows": exp, "password": "hearth123"}
truth["scanned.pdf"] = {"scanned": True}

def union():
    """Credit union: Amount + running Balance columns, full dates, negative = withdrawal."""
    c = canvas.Canvas(str(OUT / "union.pdf"), pagesize=letter)
    c.setFont("Helvetica-Bold", 14); c.drawString(50, 750, "Lakeside Federal Credit Union")
    c.setFont("Helvetica", 10); c.drawString(50, 732, "Share Draft Account  Statement Period 09/01/2026 - 09/30/2026")
    y = 690; c.setFont("Helvetica-Bold", 10)
    c.drawString(50, y, "Date"); c.drawString(130, y, "Description"); c.drawRightString(470, y, "Amount"); c.drawRightString(560, y, "Balance"); y -= 18
    c.setFont("Helvetica", 10)
    bal = 1000.00
    rows = [("09/02/2026", "POS PURCHASE KROGER #771", -54.18), ("09/03/2026", "ACH DEPOSIT EMPLOYER PAYROLL", 2210.00),
            ("09/08/2026", "ATM WITHDRAWAL 1ST ST", -60.00), ("09/15/2026", "VENMO PAYMENT 1023", -25.00),
            ("09/30/2026", "DIVIDEND", 0.87)]
    exp = []
    for d, desc, amt in rows:
        bal = round(bal + amt, 2)
        c.drawString(50, y, d); c.drawString(130, y, desc); c.drawRightString(470, y, f"{amt:,.2f}"); c.drawRightString(560, y, f"{bal:,.2f}"); y -= 15
        m, dd, yy = d.split("/"); exp.append({"date": f"{yy}-{m}-{dd}", "description": desc, "amount": amt})
    c.save()
    truth["union.pdf"] = {"kind": "bank", "rows": exp}


def card_cr():
    """Card that marks payments and credits with CR instead of a minus sign; month-name dates."""
    c = canvas.Canvas(str(OUT / "card_cr.pdf"), pagesize=letter)
    c.setFont("Helvetica-Bold", 14); c.drawString(50, 750, "Summit Rewards Card")
    c.setFont("Helvetica", 10); c.drawString(50, 732, "Statement closing date: November 20, 2026"); c.drawString(50, 718, "Minimum payment due: $25.00")
    y = 680; c.setFont("Helvetica-Bold", 10); c.drawString(50, y, "Date"); c.drawString(120, y, "Description"); c.drawRightString(560, y, "Amount"); y -= 18
    c.setFont("Helvetica", 10)
    rows = [("Oct 22", "TARGET 00012", "64.31", -64.31), ("Oct 25", "AUTOPAY PAYMENT", "300.00 CR", 300.00),
            ("Nov 02", "HULU 877-8244858 CA", "17.99", -17.99), ("Nov 09", "REI #45 RETURN", "42.50 CR", 42.50)]
    exp = []
    for d, desc, shown, amt in rows:
        c.drawString(50, y, d); c.drawString(120, y, desc); c.drawRightString(560, y, shown); y -= 15
        mon = {"Oct": "10", "Nov": "11"}[d[:3]]; exp.append({"date": f"2026-{mon}-{d[4:]}", "description": desc, "amount": amt})
    c.save()
    truth["card_cr.pdf"] = {"kind": "card", "rows": exp}


union(); card_cr()
(OUT / "truth.json").write_text(json.dumps(truth, indent=1))
print("wrote", sorted(p.name for p in OUT.iterdir()))
