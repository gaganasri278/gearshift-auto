import io
from decimal import Decimal
from datetime import datetime, timezone
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, KeepTogether
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm


def sanitize_pdf_text(text):
    """Sanitizes dynamic text for safe rendering in standard Type-1 Helvetica fonts."""
    if text is None:
        return ""
    s = str(text)
    # Replace Rupee symbol with safe representation
    s = s.replace('\u20b9', 'Rs. ')
    # Replace common Unicode typographic punctuation with ASCII equivalents
    replacements = {
        '\u2018': "'", '\u2019': "'",
        '\u201c': '"', '\u201d': '"',
        '\u2013': '-', '\u2014': '--',
        '\u2026': '...',
        '\u00a0': ' ',
    }
    for orig, rep in replacements.items():
        s = s.replace(orig, rep)
    return s


def format_currency_inr(val):
    """Formats decimal or float monetary value to Indian comma grouping with safe ASCII currency prefix."""
    try:
        amt = Decimal(str(val or '0.00'))
    except Exception:
        amt = Decimal('0.00')

    # Separate integer and fractional parts
    is_neg = amt < 0
    amt_abs = abs(amt)
    parts = f"{amt_abs:.2f}".split('.')
    int_part = parts[0]
    dec_part = parts[1]

    # Indian numbering format: last 3 digits, then groups of 2 digits
    if len(int_part) <= 3:
        formatted_int = int_part
    else:
        last3 = int_part[-3:]
        remaining = int_part[:-3]
        groups = []
        while len(remaining) > 2:
            groups.insert(0, remaining[-2:])
            remaining = remaining[:-2]
        if remaining:
            groups.insert(0, remaining)
        groups.append(last3)
        formatted_int = ','.join(groups)

    prefix = "-" if is_neg else ""
    return f"{prefix}Rs. {formatted_int}.{dec_part}"


def generate_invoice_pdf(invoice, config):
    """
    Generates a commercial automotive service invoice PDF using ReportLab.
    
    Args:
        invoice: Invoice model instance (with job_card, customer, items, payments)
        config: Application configuration dictionary or object
    
    Returns:
        bytes: PDF binary content
    """
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm
    )

    styles = getSampleStyleSheet()

    # Custom typography styles
    brand_title_style = ParagraphStyle(
        'BrandTitle',
        fontName='Helvetica-Bold',
        fontSize=18,
        leading=22,
        textColor=colors.HexColor('#0F172A')
    )
    brand_sub_style = ParagraphStyle(
        'BrandSubtitle',
        fontName='Helvetica',
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor('#475569')
    )
    invoice_title_style = ParagraphStyle(
        'InvoiceTitle',
        fontName='Helvetica-Bold',
        fontSize=18,
        leading=22,
        alignment=2, # Right aligned
        textColor=colors.HexColor('#1E293B')
    )
    invoice_meta_style = ParagraphStyle(
        'InvoiceMeta',
        fontName='Helvetica',
        fontSize=8.5,
        leading=12,
        alignment=2,
        textColor=colors.HexColor('#475569')
    )
    section_heading_style = ParagraphStyle(
        'SectionHeading',
        fontName='Helvetica-Bold',
        fontSize=10,
        leading=13,
        textColor=colors.HexColor('#1E293B')
    )
    detail_label_style = ParagraphStyle(
        'DetailLabel',
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=11,
        textColor=colors.HexColor('#64748B')
    )
    detail_value_style = ParagraphStyle(
        'DetailValue',
        fontName='Helvetica',
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor('#0F172A')
    )
    table_header_style = ParagraphStyle(
        'TableHeader',
        fontName='Helvetica-Bold',
        fontSize=8.5,
        leading=11,
        textColor=colors.white
    )
    table_cell_style = ParagraphStyle(
        'TableCell',
        fontName='Helvetica',
        fontSize=8,
        leading=11,
        textColor=colors.HexColor('#1E293B')
    )
    table_cell_bold_style = ParagraphStyle(
        'TableCellBold',
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=11,
        textColor=colors.HexColor('#1E293B')
    )
    table_cell_right_style = ParagraphStyle(
        'TableCellRight',
        fontName='Helvetica',
        fontSize=8,
        leading=11,
        alignment=2,
        textColor=colors.HexColor('#1E293B')
    )
    table_cell_right_bold = ParagraphStyle(
        'TableCellRightBold',
        fontName='Helvetica-Bold',
        fontSize=8.5,
        leading=11,
        alignment=2,
        textColor=colors.HexColor('#0F172A')
    )
    status_paid_style = ParagraphStyle(
        'StatusPaid',
        fontName='Helvetica-Bold',
        fontSize=10,
        leading=13,
        alignment=2,
        textColor=colors.HexColor('#16A34A')
    )
    status_unpaid_style = ParagraphStyle(
        'StatusUnpaid',
        fontName='Helvetica-Bold',
        fontSize=10,
        leading=13,
        alignment=2,
        textColor=colors.HexColor('#D97706')
    )
    footer_text_style = ParagraphStyle(
        'FooterText',
        fontName='Helvetica',
        fontSize=7.5,
        leading=10,
        alignment=1, # Centered
        textColor=colors.HexColor('#94A3B8')
    )
    total_label_style = ParagraphStyle(
        'TotalLabel',
        fontName='Helvetica-Bold',
        fontSize=10.5,
        leading=13,
        textColor=colors.HexColor('#0F172A')
    )
    total_amount_style = ParagraphStyle(
        'TotalAmount',
        fontName='Helvetica-Bold',
        fontSize=11.5,
        leading=14,
        alignment=2, # Right aligned
        textColor=colors.HexColor('#0F172A')
    )

    story = []

    # Workshop config parameters - strictly no fabricated values
    ws_name = sanitize_pdf_text(getattr(config, 'WORKSHOP_NAME', None) or 'GearShift Auto Workshop')
    ws_addr = sanitize_pdf_text(getattr(config, 'WORKSHOP_ADDRESS', None))
    ws_phone = sanitize_pdf_text(getattr(config, 'WORKSHOP_PHONE', None))
    ws_email = sanitize_pdf_text(getattr(config, 'WORKSHOP_EMAIL', None))
    ws_gstin = sanitize_pdf_text(getattr(config, 'WORKSHOP_GSTIN', None))
    ws_web = sanitize_pdf_text(getattr(config, 'WORKSHOP_WEBSITE', None))
    ws_terms = sanitize_pdf_text(getattr(config, 'WORKSHOP_WARRANTY_TERMS', None))
    ws_state = sanitize_pdf_text(getattr(config, 'WORKSHOP_STATE', 'KA'))

    # Entity relationships
    jc = invoice.job_card
    veh = jc.vehicle if jc else None
    booking = jc.booking if jc else None
    cust = invoice.customer

    # 1. HEADER SECTION (Brand & Workshop Info vs Invoice Meta)
    is_draft = getattr(invoice, 'status', 'issued') == 'draft'
    invoice_title_text = "ESTIMATE / DRAFT INVOICE" if is_draft else "TAX INVOICE"

    payment_status_upper = (invoice.payment_status or 'UNPAID').upper()
    payment_status_markup = (
        f"<font color='#16A34A'><b>STATUS: PAID</b></font>" if payment_status_upper == 'PAID'
        else f"<font color='#D97706'><b>STATUS: {payment_status_upper}</b></font>"
    )

    issue_date_str = invoice.created_at.strftime('%d-%b-%Y') if invoice.created_at else datetime.now(timezone.utc).strftime('%d-%b-%Y')

    # Format workshop contact strings with [Not Configured] markers if not set
    addr_line = ws_addr if ws_addr else "[Address: Not Configured]"
    contact_parts = []
    contact_parts.append(f"Phone: {ws_phone}" if ws_phone else "Phone: [Not Configured]")
    if ws_email:
        contact_parts.append(f"Email: {ws_email}")
    contact_line = " | ".join(contact_parts)

    meta_parts = []
    meta_parts.append(f"GSTIN: <b>{ws_gstin}</b>" if ws_gstin else "GSTIN: [Not Configured]")
    if ws_web:
        meta_parts.append(f"Web: {ws_web}")
    meta_line = " | ".join(meta_parts)

    left_header = [
        Paragraph(f"<b>{ws_name}</b>", brand_title_style),
        Paragraph(addr_line, brand_sub_style),
        Paragraph(contact_line, brand_sub_style),
        Paragraph(meta_line, brand_sub_style),
    ]

    right_header = [
        Paragraph(invoice_title_text, invoice_title_style),
        Paragraph(f"Invoice #: <b>{sanitize_pdf_text(invoice.invoice_number)}</b>", invoice_meta_style),
        Paragraph(f"Date: <b>{issue_date_str}</b>", invoice_meta_style),
        Paragraph(payment_status_markup, invoice_meta_style),
    ]

    header_table = Table([[left_header, right_header]], colWidths=[105 * mm, 81 * mm])
    header_table.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 0),
        ('RIGHTPADDING', (0, 0), (-1, -1), 0),
        ('TOPPADDING', (0, 0), (-1, -1), 0),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 0),
    ]))
    story.append(header_table)
    story.append(Spacer(1, 4 * mm))
    story.append(HRFlowable(width="100%", thickness=1.5, color=colors.HexColor('#0F172A'), spaceAfter=4 * mm))

    # 2. CUSTOMER & VEHICLE DETAILS GRID
    cust_name = sanitize_pdf_text(cust.full_name) if cust and cust.full_name else "N/A"
    cust_phone = sanitize_pdf_text(cust.phone) if cust and cust.phone else "N/A"
    cust_email = sanitize_pdf_text(cust.email) if cust and cust.email else "N/A"

    veh_plate = sanitize_pdf_text(veh.license_plate) if veh and veh.license_plate else "N/A"
    veh_model = sanitize_pdf_text(f"{veh.make} {veh.model}") if veh else "N/A"
    veh_year = str(veh.year) if veh and veh.year else "N/A"
    odometer_in = f"{jc.odometer_reading_in:,} km" if (jc and jc.odometer_reading_in) else "N/A"
    booking_no = sanitize_pdf_text(booking.booking_number) if booking and booking.booking_number else "N/A"
    job_card_no = sanitize_pdf_text(jc.job_card_number) if jc and jc.job_card_number else "N/A"
    mechanic_name = sanitize_pdf_text(jc.mechanic.full_name) if (jc and jc.mechanic and jc.mechanic.full_name) else "Assigned Tech"

    col1_content = [
        Paragraph("<b>BILLED TO (CUSTOMER)</b>", section_heading_style),
        Paragraph(f"<b>Name:</b> {cust_name}", detail_value_style),
        Paragraph(f"<b>Phone:</b> {cust_phone}", detail_value_style),
        Paragraph(f"<b>Email:</b> {cust_email}", detail_value_style),
    ]

    col2_content = [
        Paragraph("<b>VEHICLE DETAILS</b>", section_heading_style),
        Paragraph(f"<b>Registration:</b> {veh_plate}", detail_value_style),
        Paragraph(f"<b>Vehicle:</b> {veh_model} ({veh_year})", detail_value_style),
        Paragraph(f"<b>Odometer In:</b> {odometer_in}", detail_value_style),
    ]

    col3_content = [
        Paragraph("<b>JOB REFERENCE</b>", section_heading_style),
        Paragraph(f"<b>Job Card #:</b> {job_card_no}", detail_value_style),
        Paragraph(f"<b>Booking Ref:</b> {booking_no}", detail_value_style),
        Paragraph(f"<b>Mechanic:</b> {mechanic_name}", detail_value_style),
    ]

    info_table = Table([[col1_content, col2_content, col3_content]], colWidths=[62 * mm, 62 * mm, 62 * mm])
    info_table.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 6),
        ('RIGHTPADDING', (0, 0), (-1, -1), 6),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#F8FAFC')),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
    ]))
    story.append(info_table)
    story.append(Spacer(1, 5 * mm))

    # 3. ITEMIZED CHARGES TABLE
    items_header = [
        Paragraph("<b>#</b>", table_header_style),
        Paragraph("<b>Item Description & Scope of Work</b>", table_header_style),
        Paragraph("<b>Type</b>", table_header_style),
        Paragraph("<b>Qty</b>", table_header_style),
        Paragraph("<b>Unit Rate (Rs.)</b>", table_header_style),
        Paragraph("<b>Amount (Rs.)</b>", table_header_style),
    ]

    table_data = [items_header]

    row_idx = 1
    for item in invoice.items:
        t_label = sanitize_pdf_text((item.item_type or 'service').capitalize())
        item_desc = sanitize_pdf_text(item.description or '')
        table_data.append([
            Paragraph(str(row_idx), table_cell_style),
            Paragraph(f"<b>{item_desc}</b>", table_cell_style),
            Paragraph(t_label, table_cell_style),
            Paragraph(str(item.quantity), table_cell_right_style),
            Paragraph(format_currency_inr(item.unit_price), table_cell_right_style),
            Paragraph(format_currency_inr(item.total_price), table_cell_right_bold),
        ])
        row_idx += 1

    # If no items explicitly in invoice.items, render breakdown from labor and parts
    if len(invoice.items) == 0:
        if jc:
            for part in jc.parts:
                part_name = sanitize_pdf_text(part.part_name)
                part_num = sanitize_pdf_text(part.part_number)
                table_data.append([
                    Paragraph(str(row_idx), table_cell_style),
                    Paragraph(f"Replacement Part: <b>{part_name}</b> {f'({part_num})' if part_num else ''}", table_cell_style),
                    Paragraph("Part", table_cell_style),
                    Paragraph(str(part.quantity), table_cell_right_style),
                    Paragraph(format_currency_inr(part.unit_price), table_cell_right_style),
                    Paragraph(format_currency_inr(part.total_price), table_cell_right_bold),
                ])
                row_idx += 1
            if jc.labour_charge and Decimal(str(jc.labour_charge)) > Decimal('0.00'):
                labour_desc = sanitize_pdf_text(jc.labour_description or 'Comprehensive service labour')
                table_data.append([
                    Paragraph(str(row_idx), table_cell_style),
                    Paragraph(f"Technician Labour: <b>{labour_desc}</b>", table_cell_style),
                    Paragraph("Labour", table_cell_style),
                    Paragraph("1", table_cell_right_style),
                    Paragraph(format_currency_inr(jc.labour_charge), table_cell_right_style),
                    Paragraph(format_currency_inr(jc.labour_charge), table_cell_right_bold),
                ])
                row_idx += 1

    items_table = Table(
        table_data,
        colWidths=[10 * mm, 78 * mm, 24 * mm, 14 * mm, 30 * mm, 30 * mm]
    )
    items_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0F172A')),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ('LEFTPADDING', (0, 0), (-1, -1), 4),
        ('RIGHTPADDING', (0, 0), (-1, -1), 4),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor('#CBD5E1')),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F8FAFC')]),
    ]))
    story.append(items_table)
    story.append(Spacer(1, 4 * mm))

    # 4. TOTALS & SUMMARY SECTION - Configurable CGST/SGST vs IGST
    # Extract vehicle state from registration prefix (e.g. 'KA-01-AB-1234' -> 'KA')
    veh_plate_str = (veh.license_plate if veh else '').strip().upper()
    veh_state = veh_plate_str[:2] if len(veh_plate_str) >= 2 and veh_plate_str[:2].isalpha() else None
    
    # If vehicle state is known and differs from workshop state, apply IGST. Otherwise apply CGST + SGST (intrastate)
    is_interstate = (veh_state is not None and veh_state != ws_state) or getattr(config, 'DEFAULT_TAX_TYPE', 'intrastate') == 'interstate'

    tax_rate_val = Decimal(str(invoice.tax_rate or '18.00'))
    total_tax_amt = Decimal(str(invoice.tax_amount or '0.00'))

    totals_data = [
        [Paragraph("Labour Charges Total:", table_cell_bold_style), Paragraph(format_currency_inr(invoice.labor_total), table_cell_right_style)],
        [Paragraph("Replacement Parts Total:", table_cell_bold_style), Paragraph(format_currency_inr(invoice.parts_total), table_cell_right_style)],
        [Paragraph("<b>Taxable Subtotal:</b>", table_cell_bold_style), Paragraph(f"<b>{format_currency_inr(invoice.subtotal)}</b>", table_cell_right_bold)],
    ]

    if Decimal(str(invoice.discount_amount or '0.00')) > Decimal('0.00'):
        totals_data.append([
            Paragraph("Special Discount Applied:", table_cell_bold_style),
            Paragraph(f"-{format_currency_inr(invoice.discount_amount)}", table_cell_right_style)
        ])

    if is_interstate:
        # Integrated GST (IGST) for interstate supply
        totals_data.append([
            Paragraph(f"IGST ({tax_rate_val:.1f}%):", table_cell_style),
            Paragraph(format_currency_inr(total_tax_amt), table_cell_right_style)
        ])
    else:
        # Central GST + State GST for intrastate supply
        cgst_rate = tax_rate_val / Decimal('2.0')
        sgst_rate = cgst_rate
        cgst_amt = (total_tax_amt / Decimal('2.0')).quantize(Decimal('0.01'))
        sgst_amt = total_tax_amt - cgst_amt
        totals_data.extend([
            [Paragraph(f"CGST ({cgst_rate:.1f}%):", table_cell_style), Paragraph(format_currency_inr(cgst_amt), table_cell_right_style)],
            [Paragraph(f"SGST ({sgst_rate:.1f}%):", table_cell_style), Paragraph(format_currency_inr(sgst_amt), table_cell_right_style)],
        ])

    totals_data.append([
        Paragraph("<b>FINAL INVOICE TOTAL:</b>", total_label_style),
        Paragraph(f"<b>{format_currency_inr(invoice.total_amount)}</b>", total_amount_style)
    ])

    totals_table = Table(totals_data, colWidths=[50 * mm, 45 * mm])
    totals_table.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 3),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
        ('LEFTPADDING', (0, 0), (-1, -1), 6),
        ('RIGHTPADDING', (0, 0), (-1, -1), 6),
        ('BACKGROUND', (0, -1), (-1, -1), colors.HexColor('#F1F5F9')),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor('#CBD5E1')),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#E2E8F0')),
    ]))

    # Payment Notes on Left
    payment_info_lines = [
        Paragraph("<b>PAYMENT INFORMATION</b>", section_heading_style),
        Paragraph(f"Payment Status: <b>{invoice.payment_status.upper()}</b>", detail_value_style),
    ]

    if invoice.payment_status == 'paid':
        payment_info_lines.append(Paragraph(f"Payment Mode: <b>{(invoice.payment_method or 'Verified Gateway').upper()}</b>", detail_value_style))
        if invoice.paid_at:
            payment_info_lines.append(Paragraph(f"Payment Date: <b>{invoice.paid_at.strftime('%d-%b-%Y %I:%M %p')}</b>", detail_value_style))
    else:
        payment_info_lines.append(Paragraph("Direct UPI, NetBanking, Debit/Credit Cards & Cash at counter accepted.", detail_value_style))
        payment_info_lines.append(Paragraph(f"Workshop Desk: {ws_phone if ws_phone else '[Contact Desk]'}", detail_value_style))

    if invoice.notes:
        payment_info_lines.append(Spacer(1, 2 * mm))
        payment_info_lines.append(Paragraph(f"<b>Notes:</b> {sanitize_pdf_text(invoice.notes)}", detail_value_style))

    payment_table = Table([[payment_info_lines, totals_table]], colWidths=[91 * mm, 95 * mm])
    payment_table.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 0),
        ('RIGHTPADDING', (0, 0), (-1, -1), 0),
        ('TOPPADDING', (0, 0), (-1, -1), 0),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 0),
    ]))

    story.append(KeepTogether([payment_table]))
    story.append(Spacer(1, 6 * mm))

    # 5. TERMS & FOOTER
    terms_text = ws_terms if ws_terms else (
        "Terms & Conditions: Standard workshop terms apply. Genuine parts and labour are serviced per workshop warranty standards. "
        "Vehicle delivery is subject to full payment settlement."
    )
    terms_text = sanitize_pdf_text(terms_text)

    footer_elements = [
        HRFlowable(width="100%", thickness=0.5, color=colors.HexColor('#CBD5E1'), spaceAfter=3 * mm),
        Paragraph(terms_text, footer_text_style),
        Paragraph(
            f"This is a computer-generated tax invoice issued by {ws_name}. Valid without a physical signature.",
            footer_text_style
        ),
    ]
    story.append(KeepTogether(footer_elements))

    doc.build(story)
    buffer.seek(0)
    return buffer.getvalue()
