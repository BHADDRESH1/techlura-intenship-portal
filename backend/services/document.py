import io
import qrcode
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image
from reportlab.lib import colors
from reportlab.lib.utils import ImageReader
from datetime import datetime

class DocumentService:
    @staticmethod
    def generate_offer_letter_pdf(
        full_name: str,
        program_title: str,
        duration: str,
        start_date: str = None
    ) -> bytes:
        """Generates a professional PDF offer letter in-memory"""
        buffer = io.BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=letter,
            rightMargin=54, leftMargin=54, topMargin=54, bottomMargin=54
        )
        
        styles = getSampleStyleSheet()
        
        # Premium Brand Colors
        primary_color = colors.HexColor("#0B5ED7")
        text_color = colors.HexColor("#374151")
        
        # Custom styles
        title_style = ParagraphStyle(
            'DocTitle',
            parent=styles['Heading1'],
            fontName='Helvetica-Bold',
            fontSize=24,
            textColor=primary_color,
            spaceAfter=15
        )
        
        body_style = ParagraphStyle(
            'DocBody',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=11,
            textColor=text_color,
            leading=16,
            spaceAfter=12
        )
        
        date_str = start_date or datetime.today().strftime('%B %d, %Y')
        
        story = []
        
        # Branding Header
        story.append(Paragraph("TECHLURA", title_style))
        story.append(Paragraph("Empowering Next-Gen Engineers", ParagraphStyle('Sub', parent=styles['Normal'], fontSize=10, textColor=colors.HexColor("#6B7280"), spaceAfter=20)))
        story.append(Spacer(1, 10))
        
        # Meta info
        story.append(Paragraph(f"<b>Date:</b> {datetime.today().strftime('%B %d, %Y')}", body_style))
        story.append(Paragraph(f"<b>To:</b> {full_name}", body_style))
        story.append(Spacer(1, 15))
        
        # Subject
        story.append(Paragraph("<b>Subject: Offer of Internship</b>", ParagraphStyle('Subject', parent=body_style, fontSize=12, fontName='Helvetica-Bold')))
        story.append(Spacer(1, 10))
        
        # Body
        story.append(Paragraph(f"Dear {full_name},", body_style))
        story.append(Paragraph(
            f"Following your application and subsequent review process, we are pleased to offer you an internship position at TECHLURA. You will be joining us as an intern in our <b>{program_title}</b> track.",
            body_style
        ))
        
        story.append(Paragraph(
            f"The duration of this internship will be <b>{duration}</b>, starting on <b>{date_str}</b>. During this period, you will have the opportunity to work with production-grade engineering principles, master industry frameworks, and participate in capstone projects under the guidance of assigned mentors.",
            body_style
        ))
        
        story.append(Paragraph(
            "Please note that this is a learning-focused internship. Upon successful completion of all assignments and criteria, you will receive an official Certificate of Completion, as well as an recommendation/offer letter based on your performance.",
            body_style
        ))
        
        story.append(Paragraph(
            "To accept this offer, please log into your candidate dashboard and check the program status. We look forward to having you on board.",
            body_style
        ))
        
        story.append(Spacer(1, 30))
        
        # Signatures
        story.append(Paragraph("Sincerely,", body_style))
        story.append(Spacer(1, 15))
        story.append(Paragraph("<b>TECHLURA Internship Board</b>", ParagraphStyle('Sign', parent=body_style, fontName='Helvetica-Bold')))
        story.append(Paragraph("admin@techlura.com", ParagraphStyle('SignSub', parent=body_style, fontSize=9, textColor=colors.HexColor("#6B7280"))))
        
        doc.build(story)
        pdf_bytes = buffer.getvalue()
        buffer.close()
        return pdf_bytes

    @staticmethod
    def generate_certificate_pdf(
        full_name: str,
        program_title: str,
        date_str: str,
        certificate_number: str,
        verification_code: str
    ) -> bytes:
        """Generates a premium, printable completion certificate with a verification QR code"""
        buffer = io.BytesIO()
        # Landscape certificate layout
        doc = SimpleDocTemplate(
            buffer,
            pagesize=(11 * inch, 8.5 * inch),
            rightMargin=54, leftMargin=54, topMargin=54, bottomMargin=54
        )
        
        styles = getSampleStyleSheet()
        primary_color = colors.HexColor("#0B5ED7")
        secondary_color = colors.HexColor("#1E88E5")
        text_color = colors.HexColor("#1F2937")
        
        cert_style = ParagraphStyle(
            'CertTitle',
            parent=styles['Heading1'],
            fontName='Helvetica-Bold',
            fontSize=36,
            textColor=primary_color,
            alignment=1, # Center
            spaceAfter=20
        )
        
        sub_style = ParagraphStyle(
            'CertSub',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=14,
            textColor=colors.HexColor("#4B5563"),
            alignment=1,
            spaceAfter=30
        )
        
        name_style = ParagraphStyle(
            'CertName',
            parent=styles['Heading2'],
            fontName='Helvetica-Bold',
            fontSize=26,
            textColor=secondary_color,
            alignment=1,
            spaceAfter=20
        )
        
        body_style = ParagraphStyle(
            'CertBody',
            parent=styles['Normal'],
            fontName='Helvetica',
            fontSize=12,
            textColor=text_color,
            leading=20,
            alignment=1,
            spaceAfter=40
        )
        
        story = []
        
        story.append(Spacer(1, 20))
        story.append(Paragraph("CERTIFICATE OF COMPLETION", cert_style))
        story.append(Paragraph("This is proudly presented to", sub_style))
        story.append(Paragraph(full_name, name_style))
        
        story.append(Paragraph(
            f"for successfully completing the requirements of the <b>{program_title}</b> internship track.<br/>"
            f"The candidate demonstrated proficiency in industry best practices and completed all assigned capstone modules.",
            body_style
        ))
        
        # QR Code for Verification
        verify_url = f"https://techlura-portal.vercel.app/verify?code={verification_code}"
        qr = qrcode.QRCode(version=1, box_size=5, border=1)
        qr.add_data(verify_url)
        qr.make(fit=True)
        qr_img = qr.make_image(fill_color="black", back_color="white")
        
        qr_buffer = io.BytesIO()
        qr_img.save(qr_buffer, format="PNG")
        qr_bytes = qr_buffer.getvalue()
        qr_buffer.close()
        
        # Build layout grid using Table
        qr_flowable = Image(ImageReader(io.BytesIO(qr_bytes)), width=1.2 * inch, height=1.2 * inch)
        
        left_text = (
            f"<b>Certificate Number:</b> {certificate_number}<br/>"
            f"<b>Verification Code:</b> {verification_code}<br/>"
            f"<b>Date:</b> {date_str}"
        )
        left_paragraph = Paragraph(left_text, ParagraphStyle('LeftText', parent=styles['Normal'], fontSize=9, leading=14, textColor=colors.HexColor("#6B7280")))
        
        right_text = (
            "<b>TECHLURA BOARD</b><br/>"
            "Internship Evaluation Committee"
        )
        right_paragraph = Paragraph(right_text, ParagraphStyle('RightText', parent=styles['Normal'], alignment=2, fontSize=10, leading=14, textColor=colors.HexColor("#4B5563")))
        
        # Table layout: Left metadata | Middle QR Code | Right Signature
        data = [[left_paragraph, qr_flowable, right_paragraph]]
        table = Table(data, colWidths=[3.5 * inch, 2.5 * inch, 3.5 * inch])
        table.setStyle(TableStyle([
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('ALIGN', (1, 0), (1, 0), 'CENTER'),
        ]))
        
        story.append(table)
        
        doc.build(story)
        cert_bytes = buffer.getvalue()
        buffer.close()
        return cert_bytes
