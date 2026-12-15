import { Types } from 'mongoose';

import { ContactCategory, ContactStatus } from '../../src/constants/contact';
import {
  type ContactInquiryRecord,
  createContactInquiry,
  findAdminInquiries,
  findContactInquiryById,
  updateContactInquiryStatus,
} from '../../src/repo/contactInquiry.repo';

const mockContactInquiryModel = {
  create: jest.fn(),
  find: jest.fn(),
  findById: jest.fn(),
  countDocuments: jest.fn(),
  findByIdAndUpdate: jest.fn(),
};

jest.mock('../../src/model', () => ({
  get ContactInquiryModel() {
    return mockContactInquiryModel;
  },
}));

describe('contactInquiry repo', () => {
  const id = new Types.ObjectId();
  const now = new Date('2026-12-15T10:00:00.000Z');

  const sampleDoc: ContactInquiryRecord = {
    _id: id,
    name: 'Alice Dev',
    email: 'alice@example.com',
    category: ContactCategory.BUG_REPORT,
    subject: 'Parser crash on multiline',
    message: 'I found a bug in the parser, please fix this.',
    status: ContactStatus.OPEN,
    resolvedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('createContactInquiry persists a new inquiry with OPEN status', async () => {
    mockContactInquiryModel.create.mockResolvedValueOnce({
      toObject: () => sampleDoc,
    });

    const created = await createContactInquiry({
      name: 'Alice Dev',
      email: 'alice@example.com',
      category: ContactCategory.BUG_REPORT,
      subject: 'Parser crash on multiline',
      message: 'I found a bug in the parser, please fix this.',
    });

    expect(mockContactInquiryModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        status: ContactStatus.OPEN,
        resolvedAt: null,
      }),
    );
    expect(created).toEqual(sampleDoc);
  });

  it('findAdminInquiries supports category, status, search filters, and defaults', async () => {
    const execFind = jest.fn().mockResolvedValueOnce([sampleDoc]);
    const lean = jest.fn().mockReturnValue({ exec: execFind });
    const limit = jest.fn().mockReturnValue({ lean });
    const skip = jest.fn().mockReturnValue({ limit });
    const sort = jest.fn().mockReturnValue({ skip });

    mockContactInquiryModel.find.mockReturnValueOnce({ sort });
    mockContactInquiryModel.countDocuments.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce(1),
    });

    const result = await findAdminInquiries({
      page: 2,
      limit: 10,
      category: ContactCategory.BUG_REPORT,
      status: ContactStatus.OPEN,
      search: 'parser+bug',
    });

    expect(mockContactInquiryModel.find).toHaveBeenCalledWith(
      expect.objectContaining({
        category: ContactCategory.BUG_REPORT,
        status: ContactStatus.OPEN,
        $or: expect.any(Array),
      }),
    );
    expect(sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    expect(skip).toHaveBeenCalledWith(10);
    expect(limit).toHaveBeenCalledWith(10);
    expect(result).toEqual({ items: [sampleDoc], total: 1 });

    // Empty search / no filters branch
    execFind.mockResolvedValueOnce([]);
    mockContactInquiryModel.find.mockReturnValueOnce({ sort });
    mockContactInquiryModel.countDocuments.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce(0),
    });

    const emptyResult = await findAdminInquiries({
      page: 1,
      limit: 20,
      search: '   ',
    });
    expect(emptyResult).toEqual({ items: [], total: 0 });
  });

  it('findContactInquiryById returns null for invalid ObjectId and queries valid ObjectId', async () => {
    expect(await findContactInquiryById('invalid-id')).toBeNull();
    expect(mockContactInquiryModel.findById).not.toHaveBeenCalled();

    const execFind = jest.fn().mockResolvedValueOnce(sampleDoc).mockResolvedValueOnce(null);
    const lean = jest.fn().mockReturnValue({ exec: execFind });
    mockContactInquiryModel.findById.mockReturnValue({ lean });

    expect(await findContactInquiryById(id.toString())).toEqual(sampleDoc);
    expect(await findContactInquiryById(id.toString())).toBeNull();
  });

  it('updateContactInquiryStatus handles invalid ObjectId, RESOLVED timestamp, and non-RESOLVED reset', async () => {
    expect(await updateContactInquiryStatus('invalid-id', ContactStatus.RESOLVED)).toBeNull();

    const execUpdate = jest
      .fn()
      .mockResolvedValueOnce({ ...sampleDoc, status: ContactStatus.RESOLVED, resolvedAt: now })
      .mockResolvedValueOnce({ ...sampleDoc, status: ContactStatus.IN_REVIEW, resolvedAt: null });

    const lean = jest.fn().mockReturnValue({ exec: execUpdate });
    mockContactInquiryModel.findByIdAndUpdate.mockReturnValue({ lean });

    const resolved = await updateContactInquiryStatus(id.toString(), ContactStatus.RESOLVED);
    expect(resolved?.status).toBe(ContactStatus.RESOLVED);
    expect(mockContactInquiryModel.findByIdAndUpdate).toHaveBeenCalledWith(
      id.toString(),
      { $set: { status: ContactStatus.RESOLVED, resolvedAt: expect.any(Date) } },
      { new: true },
    );

    const inReview = await updateContactInquiryStatus(id.toString(), ContactStatus.IN_REVIEW);
    expect(inReview?.status).toBe(ContactStatus.IN_REVIEW);
    expect(mockContactInquiryModel.findByIdAndUpdate).toHaveBeenCalledWith(
      id.toString(),
      { $set: { status: ContactStatus.IN_REVIEW, resolvedAt: null } },
      { new: true },
    );
  });
});
