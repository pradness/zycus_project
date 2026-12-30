export interface SampleContractOption {
  id: string;
  label: string;
  subtitle: string;
  badge: string;
  text: string;
}

export const NORTHWIND_SAMPLE_CONTRACT = `VENDOR SERVICES AGREEMENT

This Vendor Services Agreement ("Agreement") is entered into between Northwind Vendor Solutions Pvt. Ltd. ("Vendor") and Zycus Inc. ("Customer").

1. Term and Termination. This Agreement shall commence on the Effective Date and continue for an initial term of 12 months, automatically renewing for successive 12-month terms unless either party provides written notice of non-renewal at least 10 days prior to the end of the then-current term. Either party may terminate for convenience upon 7 days' written notice.

2. Fees and Payment. Customer shall pay all invoiced amounts within 15 days of receipt. Late payments shall accrue interest at 2% per month.

3. Limitation of Liability. VENDOR'S TOTAL LIABILITY UNDER THIS AGREEMENT, WHETHER IN CONTRACT, TORT, OR OTHERWISE, SHALL NOT EXCEED THE FEES PAID BY CUSTOMER IN THE THREE (3) MONTHS PRECEDING THE CLAIM. IN NO EVENT SHALL VENDOR BE LIABLE FOR ANY INDIRECT, INCIDENTAL, OR CONSEQUENTIAL DAMAGES.

4. Indemnification. Customer shall indemnify, defend, and hold harmless Vendor from and against any and all claims, damages, liabilities, and expenses arising out of Customer's use of the services. Vendor shall have no indemnification obligations to Customer under this Agreement.

5. Data Ownership. All data, insights, and derivative works generated through Vendor's platform in connection with the services shall be owned by Vendor, and Vendor may use such data to improve its products and services generally.

6. Governing Law. This Agreement shall be governed by and construed in accordance with the laws of the jurisdiction in which Vendor's headquarters is located, and the parties consent to exclusive jurisdiction of the courts located there.

7. Confidentiality. Each party agrees to maintain the confidentiality of the other party's confidential information using reasonable care.

8. General. This Agreement constitutes the entire agreement between the parties and supersedes all prior negotiations, understandings, and agreements.`;

export const COMPLIANT_BASELINE_CONTRACT = `VENDOR SERVICES AGREEMENT

This Vendor Services Agreement ("Agreement") is entered into between Balanced Cloud Partners Inc. ("Vendor") and Zycus Inc. ("Customer").

1. Term and Termination. This Agreement shall commence on the Effective Date and continue for an initial term of 12 months, automatically renewing for successive 12-month terms unless either party provides written notice of non-renewal at least 45 days prior to the end of the then-current term. Any non-renewal or cancellation shall be without penalty. Either party may terminate for convenience upon 30 days' written notice.

2. Fees and Payment. Customer shall pay all undisputed invoiced amounts within 45 days of receipt (Net 45). No late payment interest shall accrue on amounts disputed in good faith.

3. Limitation of Liability. EACH PARTY'S TOTAL AGGREGATE LIABILITY UNDER THIS AGREEMENT, WHETHER IN CONTRACT, TORT, OR OTHERWISE, SHALL NOT EXCEED THE FEES PAID OR PAYABLE BY CUSTOMER IN THE TWELVE (12) MONTHS PRECEDING THE CLAIM. NEITHER PARTY SHALL BE LIABLE FOR ANY INDIRECT, INCIDENTAL, OR CONSEQUENTIAL DAMAGES, EXCEPT FOR INDEMNIFICATION, IP INFRINGEMENT, CONFIDENTIALITY BREACH, OR WILLFUL MISCONDUCT.

4. Indemnification. Each party shall mutually indemnify, defend, and hold harmless the other party from and against third-party claims, damages, liabilities, and expenses arising from its gross negligence, willful misconduct, or breach of applicable law. Vendor shall additionally indemnify Customer against third-party IP infringement claims arising from the services.

5. Data Ownership. All Customer data, insights, and derivative works processed or generated in connection with the services shall remain the sole and exclusive property of Customer (or its applicable customer). Vendor shall not use Customer data for any purpose other than providing the services.

6. Governing Law. This Agreement shall be governed by and construed in accordance with the laws of the State of Delaware, USA, without regard to its conflict of laws principles, and the parties consent to exclusive jurisdiction of the state and federal courts located in Wilmington, Delaware.

7. General. This Agreement constitutes the entire agreement between the parties and supersedes all prior negotiations, understandings, and agreements.`;

export const SAMPLE_CONTRACTS: SampleContractOption[] = [
  {
    id: "northwind-track-b",
    label: "Northwind Vendor Agreement",
    subtitle: "Official Track B sample with 6 planted playbook deviations + ambiguity edge cases",
    badge: "Sample Input Pack",
    text: NORTHWIND_SAMPLE_CONTRACT,
  },
  {
    id: "compliant-baseline",
    label: "Compliant Baseline Agreement",
    subtitle: "Balanced vendor agreement satisfying all 7 Zycus playbook rules (low-risk control test)",
    badge: "Control Test",
    text: COMPLIANT_BASELINE_CONTRACT,
  },
];
